package expo.modules.vpnbridge

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.VpnService
import android.os.Build
import android.util.Log
import io.nekohasekai.libbox.*
import java.net.NetworkInterface as JNetworkInterface

/** Itérateur de chaînes pour libbox. */
class StringList(private val items: List<String>) : StringIterator {
  private var i = 0
  override fun hasNext() = i < items.size
  override fun len() = items.size
  override fun next(): String = items[i++]
}

/**
 * Pont entre libbox (sing-box) et Android : création du TUN via VpnService.Builder,
 * protection des sockets (pour qu'ils ne repassent pas dans le tunnel) et suivi du réseau par défaut.
 */
class BoxPlatform(private val service: VpnService) : PlatformInterface {
  private val cm = service.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
  private var callback: ConnectivityManager.NetworkCallback? = null
  @Volatile private var current: Network? = null
  private val thread = android.os.HandlerThread("krypton-net").apply { start() }

  override fun localDNSTransport(): LocalDNSTransport? = null
  override fun usePlatformAutoDetectInterfaceControl() = true
  override fun autoDetectInterfaceControl(fd: Int) { service.protect(fd) }

  override fun openTun(options: TunOptions): Int {
    if (VpnService.prepare(service) != null) throw Exception("Autorisation VPN manquante")
    val b = service.Builder().setSession("Krypton").setMtu(options.getMTU())
    if (Build.VERSION.SDK_INT >= 29) b.setMetered(false)

    val a4 = options.getInet4Address(); while (a4.hasNext()) { val p = a4.next(); b.addAddress(p.address(), p.prefix()) }
    val a6 = options.getInet6Address(); while (a6.hasNext()) { val p = a6.next(); b.addAddress(p.address(), p.prefix()) }

    if (options.getAutoRoute()) {
      b.addDnsServer(options.getDNSServerAddress().next())
      var any4 = false
      val r4 = options.getInet4RouteRange(); while (r4.hasNext()) { val p = r4.next(); b.addRoute(p.address(), p.prefix()); any4 = true }
      val r4a = options.getInet4RouteAddress(); while (r4a.hasNext()) { val p = r4a.next(); b.addRoute(p.address(), p.prefix()); any4 = true }
      if (!any4 && options.getInet4Address().hasNext()) b.addRoute("0.0.0.0", 0)
      var any6 = false
      val r6 = options.getInet6RouteRange(); while (r6.hasNext()) { val p = r6.next(); b.addRoute(p.address(), p.prefix()); any6 = true }
      val r6a = options.getInet6RouteAddress(); while (r6a.hasNext()) { val p = r6a.next(); b.addRoute(p.address(), p.prefix()); any6 = true }
      if (!any6 && options.getInet6Address().hasNext()) b.addRoute("::", 0)
      if (Build.VERSION.SDK_INT >= 33) {
        val e4 = options.getInet4RouteExcludeAddress(); while (e4.hasNext()) { val p = e4.next(); b.excludeRoute(android.net.IpPrefix(java.net.InetAddress.getByName(p.address()), p.prefix())) }
        val e6 = options.getInet6RouteExcludeAddress(); while (e6.hasNext()) { val p = e6.next(); b.excludeRoute(android.net.IpPrefix(java.net.InetAddress.getByName(p.address()), p.prefix())) }
      }
      val inc = options.getIncludePackage(); while (inc.hasNext()) runCatching { b.addAllowedApplication(inc.next()) }
      val exc = options.getExcludePackage(); while (exc.hasNext()) runCatching { b.addDisallowedApplication(exc.next()) }
    }
    val pfd = b.establish() ?: throw Exception("Impossible d'établir le VPN (permission retirée ?)")
    return pfd.detachFd()
  }

  /**
   * Réseau physique par défaut (Wi-Fi / données), jamais notre propre VPN : NetworkRequest.Builder() exige NOT_VPN par défaut.
   * Même approche que l'app officielle sing-box : registerBestMatchingNetworkCallback (31+), requestNetwork (28-30).
   * Le premier réseau est transmis AVANT de rendre la main : sing-box en a besoin pour ses premières connexions.
   */
  override fun startDefaultInterfaceMonitor(listener: InterfaceUpdateListener) {
    val first = java.util.concurrent.CountDownLatch(1)
    val cb = object : ConnectivityManager.NetworkCallback() {
      override fun onAvailable(network: Network) { current = network; push(listener, network); first.countDown() }
      override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) { if (network == current || current == null) { current = network; push(listener, network) } }
      override fun onLinkPropertiesChanged(network: Network, lp: android.net.LinkProperties) { if (network == current) push(listener, network) }
      override fun onLost(network: Network) {
        if (network != current) return
        current = null
        runCatching { listener.updateDefaultInterface("", -1, false, false) }.onFailure { Log.w(TAG, "onLost", it) }
      }
    }
    callback = cb
    val req = android.net.NetworkRequest.Builder()
      .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
      .addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_RESTRICTED)
      .build()
    val h = android.os.Handler(thread.looper)
    try {
      when {
        Build.VERSION.SDK_INT >= 31 -> cm.registerBestMatchingNetworkCallback(req, cb, h)
        Build.VERSION.SDK_INT >= 28 -> cm.requestNetwork(req, cb, h)
        else -> cm.registerDefaultNetworkCallback(cb, h)
      }
    } catch (e: SecurityException) {
      Log.w(TAG, "callback réseau refusé, repli", e)
      cm.registerNetworkCallback(req, cb, h)
    }
    if (!first.await(3, java.util.concurrent.TimeUnit.SECONDS)) Log.w(TAG, "aucun réseau par défaut après 3 s")
  }

  private fun push(l: InterfaceUpdateListener, n: Network) = runCatching {
    val name = cm.getLinkProperties(n)?.interfaceName ?: return@runCatching
    var idx = -1
    for (i in 0 until 10) {   // l'index peut manquer un court instant juste après l'apparition du réseau
      idx = runCatching { JNetworkInterface.getByName(name)?.index ?: -1 }.getOrDefault(-1)
      if (idx > 0) break
      Thread.sleep(100)
    }
    if (idx <= 0) { Log.w(TAG, "index introuvable pour $name"); return@runCatching }
    val metered = cm.getNetworkCapabilities(n)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) == false
    l.updateDefaultInterface(name, idx, metered, false)
  }.onFailure { Log.w(TAG, "push réseau", it) }

  override fun closeDefaultInterfaceMonitor(listener: InterfaceUpdateListener) {
    callback?.let { runCatching { cm.unregisterNetworkCallback(it) } }
    callback = null; current = null
  }

  /**
   * ATTENTION : libbox lit chaque adresse avec netip.MustParsePrefix, qui fait PLANTER tout le processus si le format est
   * invalide. Android écrit les IPv6 locales avec la zone (« fe80::1%wlan0 ») : on la retire. Les indicateurs (UP, RUNNING…)
   * doivent être remplis, sinon sing-box ignore l'interface (« aucun réseau disponible »).
   */
  override fun getInterfaces(): NetworkInterfaceIterator {
    val list = ArrayList<io.nekohasekai.libbox.NetworkInterface>()
    for (n in cm.allNetworks) runCatching {
      val lp = cm.getLinkProperties(n) ?: return@runCatching
      val caps = cm.getNetworkCapabilities(n) ?: return@runCatching
      val name = lp.interfaceName ?: return@runCatching
      val j = JNetworkInterface.getByName(name) ?: return@runCatching
      val i = io.nekohasekai.libbox.NetworkInterface()
      i.name = name; i.index = j.index; i.mtu = runCatching { j.mtu }.getOrDefault(1500)
      i.addresses = StringList(j.interfaceAddresses.mapNotNull { prefixOf(it.address, it.networkPrefixLength.toInt()) })
      i.dnsServer = StringList(lp.dnsServers.mapNotNull { it.hostAddress?.substringBefore('%') })
      i.flags = flagsOf(j)
      i.metered = !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
      i.type = when {
        caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> Libbox.InterfaceTypeWIFI.toInt()
        caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> Libbox.InterfaceTypeCellular.toInt()
        caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> Libbox.InterfaceTypeEthernet.toInt()
        else -> Libbox.InterfaceTypeOther.toInt()
      }
      list.add(i)
    }.onFailure { Log.w(TAG, "interface ignorée", it) }
    return object : NetworkInterfaceIterator {
      private var k = 0
      override fun hasNext() = k < list.size
      override fun next() = list[k++]
    }
  }

  override fun underNetworkExtension() = false

  companion object {
    private const val TAG = "KryptonVpn"
    // Valeurs Linux (syscall.IFF_*) attendues par libbox.
    private const val IFF_UP = 0x1; private const val IFF_BROADCAST = 0x2; private const val IFF_LOOPBACK = 0x8
    private const val IFF_POINTOPOINT = 0x10; private const val IFF_RUNNING = 0x40; private const val IFF_MULTICAST = 0x1000

    /** « adresse/longueur » sans zone IPv6, ou null si invalide (ne jamais renvoyer un préfixe que Go ne sait pas lire). */
    fun prefixOf(a: java.net.InetAddress?, len: Int): String? {
      val host = a?.hostAddress?.substringBefore('%') ?: return null
      val max = if (a is java.net.Inet4Address) 32 else 128
      if (len < 0 || len > max || host.isEmpty()) return null
      return "$host/$len"
    }

    fun flagsOf(j: JNetworkInterface): Int {
      var f = 0
      runCatching { if (j.isUp) f = f or IFF_UP or IFF_RUNNING }
      runCatching { if (j.isLoopback) f = f or IFF_LOOPBACK }
      runCatching { if (j.isPointToPoint) f = f or IFF_POINTOPOINT else f = f or IFF_BROADCAST }
      runCatching { if (j.supportsMulticast()) f = f or IFF_MULTICAST }
      return f
    }
  }
  override fun includeAllNetworks() = false
  override fun readWIFIState(): WIFIState? = null
  override fun clearDNSCache() {}
  override fun findConnectionOwner(p: Int, sa: String, sp: Int, da: String, dp: Int): ConnectionOwner = throw Exception("non pris en charge")
  override fun sendNotification(n: Notification) {}
  override fun cancelNotification(id: String, type: Int) {}
  override fun startNeighborMonitor(l: NeighborUpdateListener) {}
  override fun closeNeighborMonitor(l: NeighborUpdateListener) {}
  override fun registerMyInterface(name: String) {}
  override fun usePlatformShell() = false
  override fun checkPlatformShell() { throw Exception("non pris en charge") }
  override fun openShellSession(u: PlatformUser, c: String, e: StringIterator, t: String, r: Int, cols: Int): ShellSession = throw Exception("non pris en charge")
  override fun lookupUser(username: String): PlatformUser = throw Exception("non pris en charge")
  override fun lookupSFTPServer(): String = throw Exception("non pris en charge")
  override fun readSystemSSHHostKey(): String = throw Exception("non pris en charge")
  override fun tailscaleHostname() = ""
  override fun usePlatformBridge() = false
  override fun createBridge(o: BridgeOptions): BridgeSession = throw Exception("non pris en charge")
}
