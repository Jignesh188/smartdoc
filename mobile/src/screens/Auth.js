import { Field } from "../components/Fields";
import React, { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { request } from "../services/api";
import { Sheet, Button, Tap } from "../components/UI";
import { useTheme } from "../theme";

const google = requireOptionalNativeModule("SmartDocGoogle");
export default function Auth({ close, success, reason }) {
  const { c, small } = useTheme();
  const [mode, setMode] = useState("login"),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [link, setLink] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [resetURL, setResetURL] = useState("");
  const reset = mode === "reset-password";
  const register = mode === "register",
    forgot = mode === "forgot-password";
  const pending = useRef(null);
  function prepare() {
    const promise = request("/auth/google/challenge", {}).catch(() => null);
    pending.current = { promise, at: Date.now() };
    return promise;
  }
  useEffect(() => {
    if (google && !pending.current) prepare();
  }, []);
  function switchTo(next) {
    setMode(next);
    setResetURL("");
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
      if (reset) {
        const token = resetURL.trim().split("#").pop();
        if (!/^usr_[a-f0-9]{16}\.[A-Za-z0-9_-]{43}$/.test(token))
          throw Error("Paste the full reset link from your email.");
        await request("/auth/reset-password", { token, password });
        setResetURL("");
        switchTo("login");
        setError("Password updated. Sign in again.");
        return;
      }
      if (useGoogle || link) {
        let proof = link?.proof;
        if (!proof) {
          const warm = pending.current;
          const challenge = await (warm && Date.now() - warm.at < 600000
            ? warm.promise
            : prepare());
          pending.current = null;
          const { nonce } =
            challenge || (await request("/auth/google/challenge", {}));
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
        reset
          ? "Set a new password"
          : link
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
      {reset && (
        <Field
          placeholder="Reset link from email"
          secureTextEntry
          autoCapitalize="none"
          value={resetURL}
          onChangeText={setResetURL}
        />
      )}
      {!reset && !link && !forgot && google && (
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
        <Field
          placeholder="Full name"
          autoComplete="name"
          value={name}
          onChangeText={setName}
        />
      )}
      {!reset && !link && (
        <Field
          placeholder="Email address"
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
      )}
      {!forgot && (
        <Field
          placeholder={reset ? "New password" : "Password"}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={register || reset ? "new-password" : "current-password"}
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
          reset
            ? "Update password"
            : busy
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
        {!register && !link && !reset && (
          <Tap disabled={busy} onPress={() => switchTo("reset-password")}>
            <Text style={{ ...small, padding: 8 }}>Use a reset link</Text>
          </Tap>
        )}
        <Tap
          disabled={busy}
          onPress={() =>
            switchTo(reset || register || forgot || link ? "login" : "register")
          }
        >
          <Text style={{ padding: 10, color: c.rust, fontWeight: "600" }}>
            {reset || register || forgot || link
              ? "Back to sign in"
              : "Create an account"}
          </Text>
        </Tap>
        {!reset && !register && !forgot && !link && (
          <Tap disabled={busy} onPress={() => switchTo("forgot-password")}>
            <Text style={{ ...small, padding: 8 }}>Forgot password?</Text>
          </Tap>
        )}
      </View>
    </Sheet>
  );
}
