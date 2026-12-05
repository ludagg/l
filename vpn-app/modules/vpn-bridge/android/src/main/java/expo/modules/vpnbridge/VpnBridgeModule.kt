package expo.modules.vpnbridge

import android.app.Activity
import android.content.Intent
import android.net.VpnService
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Pont JS <-> VpnService. SQUELETTE NON COMPILÉ : à valider sur un projet Android (expo prebuild).
 * Tant que libbox n'est pas intégré, isReady() renvoie false et l'app reste sur le moteur simulé.
 */
class VpnBridgeModule : Module() {
  private var pendingPermission: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("VpnBridge")
    Events("onStatus", "onStats")

    // Passer à true une fois libbox (et dnstt) branchés dans KryptonVpnService.
    Function("isReady") { KryptonVpnService.ENGINE_AVAILABLE }

    // Demande l'autorisation système VPN (boîte de dialogue Android).
    AsyncFunction("prepare") { promise: Promise ->
      val activity = appContext.currentActivity ?: throw CodedException("NO_ACTIVITY", "Aucune activité", null)
      val intent = VpnService.prepare(activity)
      if (intent == null) { promise.resolve(true); return@AsyncFunction }
      pendingPermission = promise
      activity.startActivityForResult(intent, REQUEST_VPN)
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode == REQUEST_VPN) {
        pendingPermission?.resolve(payload.resultCode == Activity.RESULT_OK)
        pendingPermission = null
      }
    }

    // configJson : configuration sing-box (voir src/core/singboxConfig.ts) ; dnsttJson : null en mode Rapide.
    AsyncFunction("start") { configJson: String, dnsttJson: String? ->
      val ctx = appContext.reactContext ?: throw CodedException("NO_CONTEXT", "Pas de contexte", null)
      KryptonVpnService.listener = { status, up, down -> sendEvent(if (status != null) "onStatus" else "onStats",
        if (status != null) mapOf("status" to status) else mapOf("up" to up, "down" to down)) }
      ctx.startForegroundService(Intent(ctx, KryptonVpnService::class.java)
        .setAction(KryptonVpnService.ACTION_START).putExtra("config", configJson).putExtra("dnstt", dnsttJson))
    }

    AsyncFunction("stop") {
      val ctx = appContext.reactContext ?: return@AsyncFunction
      ctx.startService(Intent(ctx, KryptonVpnService::class.java).setAction(KryptonVpnService.ACTION_STOP))
    }
  }

  companion object { private const val REQUEST_VPN = 7001 }
}
