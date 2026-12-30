package com.smartdoc.google

import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.launch

class SmartDocGoogleModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SmartDocGoogle")
    AsyncFunction("signIn") { nonce: String, promise: Promise ->
      appContext.mainQueue.launch {
        try {
          val activity = requireNotNull(appContext.currentActivity)
          val option = GetSignInWithGoogleOption.Builder(
            "972464551025-o2jo97hmtr204knflos54999tu5qm10s.apps.googleusercontent.com"
          ).setNonce(nonce).build()
          val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
          val result = CredentialManager.create(activity).getCredential(activity, request)
          promise.resolve(GoogleIdTokenCredential.createFrom(result.credential.data).idToken)
        } catch (_: GetCredentialCancellationException) {
          promise.resolve("")
        } catch (_: Exception) {
          promise.reject("GOOGLE_FAILED", "Unable to open Google sign-in.", null)
        }
      }
      Unit
    }
  }
}
