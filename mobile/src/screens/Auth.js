import React, { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { request } from "../services/api";
import { Sheet, Button, Tap } from "../components/UI";
import { field, small, c } from "../theme";

const google = requireOptionalNativeModule("SmartDocGoogle");
export default function Auth({ close, success, reason }) {
  const [mode, setMode] = useState("login"),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [link, setLink] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const register = mode === "register",
    forgot = mode === "forgot-password";
  function switchTo(next) {
    setMode(next);
    setError("");
    setPassword("");
    setLink(null);
  }
  async function submit(useGoogle = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      let result;
      if (useGoogle || link) {
        let proof = link?.proof;
        if (!proof) {
          const { nonce } = await request("/auth/google/challenge", {});
          const credential = await google.signIn(nonce);
          if (!credential) return;
          proof = { nonce, credential };
        }
        result = await request("/auth/google", {
          ...proof,
          password: link ? password : undefined,
        });
        if (result.link_required) {
          if (link) setError(result.detail || "Check your password.");
          setPassword("");
          setLink({ proof, email: result.email });
          return;
        }
      } else {
        if (!email.trim()) throw Error("Enter your email.");
        result = await request("/auth/" + mode, {
          email: email.trim(),
          password: forgot ? undefined : password,
          full_name: register ? name.trim() : undefined,
        });
        if (forgot) {
          switchTo("login");
          setError("Check your inbox for a reset link.");
          return;
        }
      }
      if (!result.user) throw Error("Could not confirm your account.");
      success(result.user);
    } catch (e) {
      setError(e.message);
      if (link) setLink(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet
      heading={
        link
          ? "Link your account"
          : forgot
            ? "Reset password"
            : register
              ? "Create account"
              : "Sign in to SmartDoc"
      }
      close={() => {
        if (!busy) close();
      }}
    >
      <Text style={small}>
        {link
          ? "Enter your SmartDoc password for " + link.email
          : forgot
            ? "We’ll email you a reset link."
            : reason}
      </Text>
      {!link && !forgot && google && (
        <>
          <Button
            light
            disabled={busy}
            label="Continue with Google"
            onPress={() => submit(true)}
          />
          <Text style={{ ...small, textAlign: "center" }}>or use email</Text>
        </>
      )}
      {!link && register && (
        <TextInput
          style={field}
          placeholder="Full name"
          autoComplete="name"
          value={name}
          onChangeText={setName}
        />
      )}
      {!link && (
        <TextInput
          style={field}
          placeholder="Email address"
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
      )}
      {!forgot && (
        <TextInput
          style={field}
          placeholder="Password"
          secureTextEntry
          autoCapitalize="none"
          autoComplete={register ? "new-password" : "current-password"}
          value={password}
          onChangeText={setPassword}
        />
      )}
      {register && !link && (
        <Text style={small}>
          Use at least 8 characters with uppercase, lowercase and a number.
        </Text>
      )}
      {!!error && (
        <Text accessibilityLiveRegion="polite" style={{ color: c.rust }}>
          {error}
        </Text>
      )}
      <Button
        disabled={busy}
        label={
          busy
            ? "Please wait…"
            : link
              ? "Link account"
              : register
                ? "Create account"
                : forgot
                  ? "Send reset link"
                  : "Sign in"
        }
        onPress={() => submit()}
      />
      <View style={{ gap: 6, alignItems: "center" }}>
        <Tap
          disabled={busy}
          onPress={() =>
            switchTo(register || forgot || link ? "login" : "register")
          }
        >
          <Text style={{ padding: 10, color: c.rust, fontWeight: "600" }}>
            {register || forgot || link
              ? "Back to sign in"
              : "Create an account"}
          </Text>
        </Tap>
        {!register && !forgot && !link && (
          <Tap disabled={busy} onPress={() => switchTo("forgot-password")}>
            <Text style={{ ...small, padding: 8 }}>Forgot password?</Text>
          </Tap>
        )}
      </View>
    </Sheet>
  );
}
