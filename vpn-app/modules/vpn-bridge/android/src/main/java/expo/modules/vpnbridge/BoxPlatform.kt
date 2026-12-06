package expo.modules.vpnbridge

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.VpnService
import android.os.Build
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

  override fun startDefaultInterfaceMonitor(listener: InterfaceUpdateListener) {
    val cb = object : ConnectivityManager.NetworkCallback() {
      override fun onAvailable(network: Network) { push(listener, network) }
      override fun onLost(network: Network) { listener.updateDefaultInterface("", -1, false, false) }
      override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) { push(listener, network) }
    }
    callback = cb
    val req = android.net.NetworkRequest.Builder()
      .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
      .addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_RESTRICTED)
      .addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
      .build()
    try {
      cm.registerDefaultNetworkCallback(cb)
    } catch (e: SecurityException) {
      // Certains Android/ROM refusent le callback par défaut : on se rabat sur une requête classique.
      cm.registerNetworkCallback(req, cb)
    }
  }

  private fun push(l: InterfaceUpdateListener, n: Network) {
    val name = cm.getLinkProperties(n)?.interfaceName ?: return
    val idx = runCatching { JNetworkInterface.getByName(name)?.index ?: 0 }.getOrDefault(0)
    val metered = cm.getNetworkCapabilities(n)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) == false
    l.updateDefaultInterface(name, idx, metered, false)
  }

  override fun closeDefaultInterfaceMonitor(listener: InterfaceUpdateListener) {
    callback?.let { runCatching { cm.unregisterNetworkCallback(it) } }
    callback = null
  }

  override fun getInterfaces(): NetworkInterfaceIterator {
    val list = ArrayList<io.nekohasekai.libbox.NetworkInterface>()
    for (n in cm.allNetworks) {
      val lp = cm.getLinkProperties(n) ?: continue
      val caps = cm.getNetworkCapabilities(n) ?: continue
      val j = JNetworkInterface.getByName(lp.interfaceName ?: continue) ?: continue
      val i = io.nekohasekai.libbox.NetworkInterface()
      i.name = lp.interfaceName; i.index = j.index; i.mtu = runCatching { j.mtu }.getOrDefault(1500)
      i.addresses = StringList(j.interfaceAddresses.map { it.address.hostAddress + "/" + it.networkPrefixLength })
      i.dnsServer = StringList(lp.dnsServers.mapNotNull { it.hostAddress })
      i.metered = !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
      i.type = when {
        caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> Libbox.InterfaceTypeWIFI.toInt()
        caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> Libbox.InterfaceTypeCellular.toInt()
        caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> Libbox.InterfaceTypeEthernet.toInt()
        else -> Libbox.InterfaceTypeOther.toInt()
      }
      list.add(i)
    }
    return object : NetworkInterfaceIterator {
      private var k = 0
      override fun hasNext() = k < list.size
      override fun next() = list[k++]
    }
  }

  override fun underNetworkExtension() = false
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
