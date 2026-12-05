package expo.modules.vpnbridge

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.net.VpnService

/**
 * Service VPN au premier plan. SQUELETTE : le tunnel réel est à brancher (TODO libbox).
 *
 * Étapes à implémenter :
 *  1. Au ACTION_START : si "dnstt" fourni, lancer dnstt-client (bibliothèque Go) sur 127.0.0.1:7000.
 *  2. Démarrer libbox avec "config" (inbound TUN) : libbox fournit la PlatformInterface, qui appelle
 *     VpnService.Builder (addAddress, addRoute, setSession, establish) et protect(fd) pour exclure ses propres sockets.
 *  3. Relayer l'état ("connecting" -> "connected" -> "disconnected"/"error") et les débits via [listener].
 *  4. Kill switch : le champ strict_route de la config TUN + Builder.setBlocking ; reconnexion gérée côté JS.
 *  5. ACTION_STOP : fermer libbox et dnstt, stopForeground, stopSelf.
 */
class KryptonVpnService : VpnService() {
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_START -> {
        startForeground(1, notification())
        listener?.invoke("connecting", null, null)
        // TODO: démarrer dnstt + libbox ; tant que ce n'est pas fait, on refuse proprement.
        listener?.invoke("error", null, null)
        stopSelf()
      }
      ACTION_STOP -> { listener?.invoke("disconnected", null, null); stopForeground(STOP_FOREGROUND_REMOVE); stopSelf() }
    }
    return START_NOT_STICKY
  }

  private fun notification(): Notification {
    val nm = getSystemService(NotificationManager::class.java)
    nm.createNotificationChannel(NotificationChannel(CHANNEL, "VPN", NotificationManager.IMPORTANCE_LOW))
    return Notification.Builder(this, CHANNEL).setContentTitle("Krypton est actif").setSmallIcon(android.R.drawable.ic_lock_lock).setOngoing(true).build()
  }

  companion object {
    const val ACTION_START = "expo.modules.vpnbridge.START"
    const val ACTION_STOP = "expo.modules.vpnbridge.STOP"
    private const val CHANNEL = "vpn"
    /** Passer à true quand libbox est intégré. */
    const val ENGINE_AVAILABLE = false
    var listener: ((status: String?, up: Long?, down: Long?) -> Unit)? = null
  }
}
