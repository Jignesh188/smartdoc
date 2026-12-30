import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Linking, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import { requireOptionalNativeModule } from 'expo';

const google = requireOptionalNativeModule('SmartDocGoogle');

const site = 'https://smartdoc-m52p.vercel.app/';
const source = { uri: site };

export default function App() {
  const browser = useRef(null);
  const back = useRef(false);
  const signingIn = useRef(false);
  async function handleMessage({ nativeEvent: { url, data } }) {
    if (!google || signingIn.current || !url.startsWith(site) ||
        !/^smartdoc-google:[A-Za-z0-9_-]{43}$/.test(data)) return;
    const nonce = data.split(':')[1];
    signingIn.current = true;
    let credential = null;
    try {
      credential = await google.signIn(nonce);
    } catch {
      // Never expose native exceptions or credentials in logs.
    } finally {
      signingIn.current = false;
    }
    browser.current?.injectJavaScript(`
      if (location.origin === 'https://smartdoc-m52p.vercel.app' &&
          ['/login','/register'].includes(location.pathname)) {
        window.dispatchEvent(new CustomEvent('smartdoc-google', {
          detail: ${JSON.stringify({ nonce, credential })}
        }));
      }
      true;`);
  }
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!back.current || !browser.current) return false;
      browser.current.goBack();
      return true;
    });
    return () => listener.remove();
  }, []);

  function navigate({ url }) {
    if (url.startsWith(site) || url === 'about:blank' || url.startsWith('blob:')) return true;
    if (/^https?:\/\//.test(url)) Linking.openURL(url).catch(() => setFailed(true));
    return false;
  }

  return <SafeAreaProvider>
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <StatusBar style="dark" />
      {failed ? <View style={{ flex: 1, justifyContent: 'center', padding: 32, gap: 16 }}>
        <Text style={{ color: '#C23101', fontWeight: '700' }}>smartdoc</Text>
        <Text style={{ color: '#302B28', fontSize: 28, fontWeight: '700' }}>Unable to open SmartDoc</Text>
        <Text style={{ color: '#66615C', fontSize: 16 }}>Check your connection and try again.</Text>
        <Pressable accessibilityRole="button" onPress={() => {
          back.current = false;
          setProgress(0);
          setFailed(false);
        }} style={{ backgroundColor: '#C23101', padding: 16, borderRadius: 14 }}>
          <Text style={{ textAlign: 'center', color: 'white', fontWeight: '700' }}>Try again</Text>
        </Pressable>
      </View> : <>
        <View style={{ height: 2, backgroundColor: '#ECECE5' }}>
          <View style={{ flex: 1, backgroundColor: '#F43E01', width: (progress * 100) + '%' }} />
        </View>
        <WebView ref={browser} source={source}
          applicationNameForUserAgent={google ? 'SmartDocAndroid/2' : undefined}
          onMessage={handleMessage}
          onShouldStartLoadWithRequest={navigate}
          onNavigationStateChange={state => { back.current = state.canGoBack; }}
          onLoadProgress={({ nativeEvent }) => setProgress(nativeEvent.progress)}
          onError={() => setFailed(true)}
          onHttpError={({ nativeEvent }) => {
            if (nativeEvent.statusCode >= 500) setFailed(true);
          }} />
      </>}
    </SafeAreaView>
  </SafeAreaProvider>;
}
