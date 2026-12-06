package expo.modules.vpnbridge

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.VpnService
import android.os.Build
import android.util.Log
import io.nekohasekai.libbox.*
import java.io.File

/**
 * Service VPN au premier plan : démarre sing-box (libbox) avec la configuration fournie par l'app (TUN + VLESS Reality
 * ou SOCKS vers dnstt) et relaie état + débits vers JavaScript.
 */
class KryptonVpnService : VpnService(), CommandServerHandler {
  private var server: CommandServer? = null
  private var client: CommandClient? = null
  private val seen = HashMap<String, Long>()

  override fun onCreate() { super.onCreate(); CrashReports.install(this) }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_START -> {
        val config = intent.getStringExtra("config") ?: return fail("config manquante")
        startInForeground()
        listener?.invoke("connecting", null, null)
        val dnstt = intent.getStringExtra("dnstt")
        val sshws = intent.getStringExtra("sshws")
        // Un seul démarrage/arrêt à la fois, dans l'ordre : sinon deux moteurs se disputent le cache (« initialize cache-file: timeout »).
        worker.execute { runCatching { start(config, dnstt, sshws) }.onFailure { Log.e(TAG, "start", it); fail("${it.javaClass.simpleName}: ${it.message ?: "erreur"}") } }
      }
      ACTION_STOP -> worker.execute { stopEverything("disconnected") }
    }
    return START_NOT_STICKY
  }

  private fun start(config: String, dnstt: String?, sshws: String?) {
    closeEngine()   // instance précédente (nouvelle tentative, autre mode, reconnexion) : la fermer AVANT d'en ouvrir une autre
    if (dnstt != null) startDnstt(org.json.JSONObject(dnstt))
    if (sshws != null) startSshws(org.json.JSONObject(sshws))
    // Résolveur de l'opérateur, lu AVANT l'ouverture du TUN : il sert à trouver l'adresse du serveur VPN (domaine du CDN).
    val cfg = config.replace("@@SYSTEM_DNS@@", runCatching { systemDns() }.getOrDefault("1.1.1.1"))
    setupLibbox()
    val s = Libbox.newCommandServer(this, BoxPlatform(this))
    server = s
    s.start()
    s.startOrReloadService(cfg, OverrideOptions())
    listener?.invoke("connected", null, null)
    watchTraffic()
  }

  /** Mode Secours : client dnstt local (127.0.0.1:7000) que sing-box utilise comme sortie SOCKS. */
  private fun startDnstt(c: org.json.JSONObject) {
    var resolver = c.optString("resolver")
    if (resolver.isBlank()) resolver = systemDns() + ":53"   // résolveur de l'opérateur, lu AVANT l'ouverture du TUN
    io.nekohasekai.dnsttlib.Dnsttlib.start(c.getString("domain"), c.getString("pubkey"), resolver, c.getString("listen"),
      object : io.nekohasekai.dnsttlib.Protector { override fun protect(fd: Int) = this@KryptonVpnService.protect(fd) })
  }

  /** Mode Discret (CDN) : client SSH-sur-WebSocket local (127.0.0.1:7001) que sing-box utilise comme sortie SOCKS. */
  private fun startSshws(c: org.json.JSONObject) {
    io.nekohasekai.sshwslib.Sshwslib.start(
      c.getString("connectAddr"), c.getLong("port"), c.getString("hostHeader"), c.getString("path"),
      c.optString("ua"), c.getString("username"), c.getString("password"), c.getString("listen"),
      object : io.nekohasekai.sshwslib.Protector { override fun protect(fd: Int) = this@KryptonVpnService.protect(fd) })
  }

  private fun systemDns(): String {
    val cm = getSystemService(android.net.ConnectivityManager::class.java)
    val ip = cm.getLinkProperties(cm.activeNetwork)?.dnsServers?.firstOrNull { it is java.net.Inet4Address }?.hostAddress
    return ip ?: throw Exception("Aucun résolveur DNS système trouvé")
  }

  private fun setupLibbox() {
    val base = filesDir.absolutePath
    val o = SetupOptions().apply {
      basePath = base; workingPath = File(base, "work").absolutePath; tempPath = cacheDir.absolutePath
      commandServerListenPort = 0; commandServerSecret = ""; logMaxLines = 200; debug = false
      fixAndroidStack = Build.VERSION.SDK_INT in 24..28
    }
    Libbox.setup(o)
  }

  /** Débits affichés dans l'app (information seulement : le quota réel est compté côté serveur). */
  private fun watchTraffic() {
    val opts = CommandClientOptions().apply {
      addCommand(Libbox.CommandStatus.toInt()); addCommand(Libbox.CommandLog.toInt()); statusInterval = 1_000_000_000L
    }
    val c = Libbox.newCommandClient(object : CommandClientHandler {
      override fun writeStatus(m: StatusMessage) { if (m.trafficAvailable) listener?.invoke(null, m.uplink, m.downlink) }
      override fun connected() {}
      override fun disconnected(message: String) {}
      override fun clearLogs() {}
      override fun initializeClashMode(l: StringIterator, current: String) {}
      override fun setDefaultLogLevel(level: Int) {}
      override fun updateClashMode(m: String) {}
      override fun writeConnectionEvents(e: ConnectionEvents) {}
      override fun writeGroups(g: OutboundGroupIterator) {}
      // Avertissements et erreurs du moteur (niveaux sing-box : 2 = error, 3 = warn) relayés au journal de l'app,
      // dédoublonnés : c'est là qu'on lit pourquoi le trafic ne passe pas (délai, TLS, refus du serveur…).
      override fun writeLogs(l: LogIterator) {
        while (l.hasNext()) {
          val e = l.next()
          if (e.level > 3) continue
          val msg = e.message.replace(Regex("\\u001B\\[[0-9;]*m"), "").trim()
          val key = msg.replace(Regex("\\[\\d+ [^\\]]*\\]"), "").replace(Regex("\\d+"), "#").take(160)
          val now = System.currentTimeMillis()
          if ((seen[key] ?: 0L) > now - 15_000) continue
          seen[key] = now
          if (seen.size > 200) seen.clear()
          logListener?.invoke(if (e.level <= 2) "erreur : $msg" else "attention : $msg")
        }
      }
      override fun writeOutbounds(o: OutboundGroupItemIterator) {}
    }, opts)
    client = c
    runCatching { c.connect() }.onFailure { Log.w(TAG, "stats indisponibles", it) }
  }

  private fun fail(message: String): Int {
    Log.e(TAG, message)
    lastError = message
    stopEverything("error")
    return START_NOT_STICKY
  }

  @Synchronized private fun closeEngine() {
    runCatching { client?.disconnect() }; client = null
    runCatching { io.nekohasekai.dnsttlib.Dnsttlib.stop() }
    runCatching { io.nekohasekai.sshwslib.Sshwslib.stop() }
    runCatching { server?.closeService() }
    runCatching { server?.close() }; server = null
  }

  @Synchronized private fun stopEverything(finalStatus: String) {
    closeEngine()
    listener?.invoke(finalStatus, null, null)
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onRevoke() { worker.execute { stopEverything("disconnected") } }
  override fun onDestroy() { runCatching { server?.close() }; super.onDestroy() }

  // CommandServerHandler
  override fun serviceStop() { worker.execute { stopEverything("disconnected") } }
  override fun serviceReload() {}
  override fun getSystemProxyStatus(): SystemProxyStatus = SystemProxyStatus()
  override fun setSystemProxyEnabled(enabled: Boolean) {}
  override fun triggerNativeCrash() {}
  override fun writeDebugMessage(message: String) { Log.d(TAG, message) }
  override fun connectSSHAgent(): Int = throw Exception("non pris en charge")

  private fun startInForeground() {
    val nm = getSystemService(NotificationManager::class.java)
    nm.createNotificationChannel(NotificationChannel(CHANNEL, "VPN", NotificationManager.IMPORTANCE_LOW))
    val n = Notification.Builder(this, CHANNEL).setContentTitle("Krypton est actif").setSmallIcon(android.R.drawable.ic_lock_lock).setOngoing(true).build()
    if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED) else startForeground(1, n)
  }

  companion object {
    private const val TAG = "KryptonVpn"
    const val ACTION_START = "expo.modules.vpnbridge.START"
    const val ACTION_STOP = "expo.modules.vpnbridge.STOP"
    private const val CHANNEL = "vpn"
    /** libbox + dnstt sont embarqués (libs/libbox.aar, voir scripts/build-libbox.sh). */
    const val ENGINE_AVAILABLE = true
    @Volatile var lastError: String? = null
    /** File unique (statique : survit à la recréation du service) pour démarrages et arrêts. */
    private val worker = java.util.concurrent.Executors.newSingleThreadExecutor()
    var listener: ((status: String?, up: Long?, down: Long?) -> Unit)? = null
    var logListener: ((String) -> Unit)? = null
  }
}
