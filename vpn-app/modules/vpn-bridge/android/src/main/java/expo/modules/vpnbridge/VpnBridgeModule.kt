package expo.modules.vpnbridge

import android.app.Activity
import android.content.Intent
import android.net.VpnService
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Pont JS <-> VpnService. isReady() renvoie false si le moteur n'est pas embarqué : l'app reste alors sur le moteur simulé.
 */
class VpnBridgeModule : Module() {
  private var pendingPermission: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("VpnBridge")
    Events("onStatus", "onStats", "onLog")

    OnCreate { appContext.reactContext?.let { CrashReports.install(it) } }

    Function("isReady") { KryptonVpnService.ENGINE_AVAILABLE }

    // Rapport du dernier plantage (moteur Go ou code Kotlin), "" s'il n'y en a pas.
    Function("takeCrashReport") { appContext.reactContext?.let { CrashReports.take(it) } ?: "" }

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
    AsyncFunction("start") { configJson: String, dnsttJson: String?, sshwsJson: String? ->
      val ctx = appContext.reactContext ?: throw CodedException("NO_CONTEXT", "Pas de contexte", null)
      KryptonVpnService.listener = { status, up, down -> sendEvent(if (status != null) "onStatus" else "onStats",
        if (status != null) mapOf("status" to status, "message" to (if (status == "error") (KryptonVpnService.lastError ?: "") else "")) else mapOf("up" to up, "down" to down)) }
      KryptonVpnService.logListener = { line -> sendEvent("onLog", mapOf("message" to line)) }
      ctx.startForegroundService(Intent(ctx, KryptonVpnService::class.java)
        .setAction(KryptonVpnService.ACTION_START).putExtra("config", configJson).putExtra("dnstt", dnsttJson).putExtra("sshws", sshwsJson))
      true   // renvoyer un type simple : ni ComponentName (non sérialisable), ni null (type Nothing? refusé)
    }

    AsyncFunction("stop") {
      appContext.reactContext?.let { ctx ->
        ctx.startService(Intent(ctx, KryptonVpnService::class.java).setAction(KryptonVpnService.ACTION_STOP))
      }
      null
    }
  }

  companion object { private const val REQUEST_VPN = 7001 }
}
