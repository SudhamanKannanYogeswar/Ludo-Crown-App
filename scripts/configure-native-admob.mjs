import fs from 'node:fs';
import path from 'node:path';

const target = (process.argv[2] || 'all').toLowerCase();

const ADMOB_APP_ID_RE = /^ca-app-pub-\d{10,20}~\d{6,16}$/;
const RAW_ANDROID_APP_ID = (process.env.ADMOB_ANDROID_APP_ID || '').trim();
const ANDROID_APP_ID = ADMOB_APP_ID_RE.test(RAW_ANDROID_APP_ID)
  ? RAW_ANDROID_APP_ID
  : 'ca-app-pub-3940256099942544~3347511713';
if (RAW_ANDROID_APP_ID && !ADMOB_APP_ID_RE.test(RAW_ANDROID_APP_ID)) {
  console.warn('WARNING: Ignoring malformed ADMOB_ANDROID_APP_ID; falling back to Google test App ID.');
}

const RAW_IOS_APP_ID = (process.env.ADMOB_IOS_APP_ID || '').trim();
const IOS_APP_ID = ADMOB_APP_ID_RE.test(RAW_IOS_APP_ID)
  ? RAW_IOS_APP_ID
  : 'ca-app-pub-3940256099942544~1458002511';
if (RAW_IOS_APP_ID && !ADMOB_APP_ID_RE.test(RAW_IOS_APP_ID)) {
  console.warn('WARNING: Ignoring malformed ADMOB_IOS_APP_ID; falling back to Google test App ID.');
}

function readFirebaseAppletConfig() {
  try {
    const cfgPath = path.resolve('firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    }
  } catch {
    // ignore
  }
  return {};
}

function readWebOAuthClientId() {
  const cfg = readFirebaseAppletConfig();
  return typeof cfg?.oAuthClientId === 'string' ? cfg.oAuthClientId.trim() : '';
}

function ensurePermission(xml, permissionName) {
  if (xml.includes(permissionName)) return xml;
  return xml.replace(
    '<application',
    `    <uses-permission android:name="${permissionName}" />\n\n    <application`
  );
}

function formatSha1Hex(rawHex) {
  const clean = String(rawHex || '').replace(/[^a-fA-F0-9]/g, '').toUpperCase();
  if (clean.length !== 40) return clean;
  return clean.match(/.{2}/g).join(':');
}

function configurePlayStoreSdkAndVersion() {
  const minSdk = Number.parseInt(process.env.ANDROID_MIN_SDK || '24', 10) || 24;
  const targetSdk = Number.parseInt(process.env.ANDROID_TARGET_SDK || '36', 10) || 36;
  const versionCode = Number.parseInt(process.env.ANDROID_VERSION_CODE || '101', 10) || 101;
  const versionName = (process.env.ANDROID_VERSION_NAME || `1.0.${versionCode}`).trim();

  // 1. Upgrade minSdkVersion to API 24 (Google Play automatic protection requirement)
  //    and compileSdkVersion / targetSdkVersion to API 36 (Google Play Store target SDK requirement)
  const varsPath = path.resolve('android/variables.gradle');
  if (fs.existsSync(varsPath)) {
    let vars = fs.readFileSync(varsPath, 'utf8');
    if (/minSdkVersion\s*=\s*\d+/.test(vars)) {
      vars = vars.replace(/minSdkVersion\s*=\s*\d+/, `minSdkVersion = ${minSdk}`);
    } else {
      vars = vars.replace(/ext\s*\{/, `ext {\n    minSdkVersion = ${minSdk}`);
    }
    vars = vars.replace(/compileSdkVersion\s*=\s*\d+/, `compileSdkVersion = ${targetSdk}`);
    vars = vars.replace(/targetSdkVersion\s*=\s*\d+/, `targetSdkVersion = ${targetSdk}`);
    if (vars.includes('rgcfaIncludeGoogle')) {
      vars = vars.replace(/rgcfaIncludeGoogle\s*=\s*(true|false)/, 'rgcfaIncludeGoogle = true');
    } else {
      vars = vars.replace(/ext\s*\{/, 'ext {\n    rgcfaIncludeGoogle = true');
    }
    fs.writeFileSync(varsPath, vars, 'utf8');
    console.log(
      `Configured android/variables.gradle: minSdkVersion=${minSdk}, compileSdkVersion=${targetSdk}, targetSdkVersion=${targetSdk}, rgcfaIncludeGoogle=true`
    );
  } else {
    console.warn('android/variables.gradle not found; skipping SDK/GoogleAuth patch.');
  }

  // 2. Suppress AGP tested-compileSdk warning when building API 36 on Capacitor 6 AGP 8.2.x
  const gradlePropsPath = path.resolve('android/gradle.properties');
  if (fs.existsSync(gradlePropsPath)) {
    let props = fs.readFileSync(gradlePropsPath, 'utf8');
    if (/android\.suppressUnsupportedCompileSdk\s*=/.test(props)) {
      props = props.replace(
        /android\.suppressUnsupportedCompileSdk\s*=.*/,
        `android.suppressUnsupportedCompileSdk=${targetSdk}`
      );
    } else {
      props += `\nandroid.suppressUnsupportedCompileSdk=${targetSdk}\n`;
    }
    fs.writeFileSync(gradlePropsPath, props, 'utf8');
  }

  // 3. Patch versionCode & versionName in android/app/build.gradle and add unified keystore signing hook
  //    so BOTH debug & release APKs use the registered permanent keystore when passed via -PludoStoreFile=...
  const appGradlePath = path.resolve('android/app/build.gradle');
  if (fs.existsSync(appGradlePath)) {
    let appGradle = fs.readFileSync(appGradlePath, 'utf8');
    appGradle = appGradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
    appGradle = appGradle.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);

    if (!appGradle.includes('ludoPermanentSigning')) {
      const signingHook = `
android {
    if (project.hasProperty('ludoStoreFile') && file(project.property('ludoStoreFile')).exists()) {
        signingConfigs {
            ludoPermanentSigning {
                storeFile file(project.property('ludoStoreFile'))
                storePassword project.property('ludoStorePassword')
                keyAlias project.property('ludoKeyAlias')
                keyPassword project.property('ludoKeyPassword')
            }
        }
        buildTypes {
            debug {
                signingConfig signingConfigs.ludoPermanentSigning
            }
            release {
                signingConfig signingConfigs.ludoPermanentSigning
            }
        }
    }
}
`;
      appGradle += signingHook;
    }

    fs.writeFileSync(appGradlePath, appGradle, 'utf8');
    console.log(
      `Configured Android release version: versionCode=${versionCode}, versionName="${versionName}" (unified keystore signing hook ready)`
    );
  }

  return true;
}

function installLudoCrownLauncherIcons() {
  const icon512 = path.resolve('public/pwa-512x512.png');
  const iconMaskable = path.resolve('public/pwa-maskable-512x512.png');
  const resDir = path.resolve('android/app/src/main/res');
  if (!fs.existsSync(resDir) || !fs.existsSync(icon512)) {
    return;
  }

  const fgSource = fs.existsSync(iconMaskable) ? iconMaskable : icon512;
  const mipmapDirs = [
    'mipmap-mdpi',
    'mipmap-hdpi',
    'mipmap-xhdpi',
    'mipmap-xxhdpi',
    'mipmap-xxxhdpi',
  ];

  let replaced = 0;
  for (const dirName of mipmapDirs) {
    const targetDir = path.join(resDir, dirName);
    if (!fs.existsSync(targetDir)) continue;
    fs.copyFileSync(icon512, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(icon512, path.join(targetDir, 'ic_launcher_round.png'));
    fs.copyFileSync(fgSource, path.join(targetDir, 'ic_launcher_foreground.png'));
    replaced++;
  }

  // Match adaptive icon background color to the sunlit sky-blue edge of Ludo Crown's icon
  const bgValuesPath = path.join(resDir, 'values', 'ic_launcher_background.xml');
  if (fs.existsSync(bgValuesPath)) {
    let bgXml = fs.readFileSync(bgValuesPath, 'utf8');
    bgXml = bgXml.replace(
      /<color name="ic_launcher_background">[^<]*<\/color>/,
      '<color name="ic_launcher_background">#5BCAFF</color>'
    );
    fs.writeFileSync(bgValuesPath, bgXml, 'utf8');
  }

  if (replaced > 0) {
    console.log(`Installed Ludo Crown app launcher icon across ${replaced} Android mipmap densities`);
  }
}

function configureAndroidSystemBarsAndInsets() {
  const mainActivityPath = path.resolve(
    'android/app/src/main/java/com/ludocrown/game/MainActivity.java'
  );
  if (!fs.existsSync(mainActivityPath)) {
    console.warn('MainActivity.java not found; skipping Android 15 system bar insets patch.');
    return;
  }

  const mainActivitySource = `package com.ludocrown.game;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private volatile boolean keepScreenOnRequested = false;
    private boolean screenBridgeAttached = false;

    private final class NativeScreenBridge {
        @JavascriptInterface
        public void setKeepScreenOn(final boolean keepOn) {
            keepScreenOnRequested = keepOn;
            applyKeepScreenOnFlag(keepOn);
        }
    }

    private void applyKeepScreenOnFlag(final boolean keepOn) {
        runOnUiThread(() -> {
            Window window = getWindow();
            if (window == null) return;
            if (keepOn) {
                window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
    }

    private void attachScreenBridgeIfReady() {
        if (screenBridgeAttached) return;
        try {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                WebView webView = this.bridge.getWebView();
                webView.addJavascriptInterface(new NativeScreenBridge(), "LudoNativeScreen");
                screenBridgeAttached = true;
            }
        } catch (Exception ignored) {
            // Keep app startup completely resilient
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        attachScreenBridgeIfReady();

        Window window = getWindow();
        window.setStatusBarColor(Color.WHITE);
        window.setNavigationBarColor(Color.WHITE);

        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(true);
            controller.setAppearanceLightNavigationBars(true);
        }

        // Adapt cleanly to Android 15 (API 35+) edge-to-edge enforcement:
        // Pad the root content container by system bars (top status bar + bottom Back/Home/Recents
        // nav buttons), display cutouts, and IME keyboard so app UI and AdMob banners never overlap.
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(Color.WHITE);
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                        | WindowInsetsCompat.Type.ime()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        attachScreenBridgeIfReady();
        applyKeepScreenOnFlag(keepScreenOnRequested);
    }

    @Override
    public void onPause() {
        applyKeepScreenOnFlag(false);
        super.onPause();
    }
}
`;

  fs.writeFileSync(mainActivityPath, mainActivitySource, 'utf8');
  console.log(
    'Patched MainActivity.java with Android 15 WindowInsetsCompat safe-area handling & FLAG_KEEP_SCREEN_ON gameplay bridge'
  );
}

function enableGoogleAuthInVariablesGradle() {
  return configurePlayStoreSdkAndVersion();
}

function configureAndroidFirebaseGradle() {
  const googleAuthEnabled = enableGoogleAuthInVariablesGradle();
  const appletCfg = readFirebaseAppletConfig();
  const expectedProjectId = String(appletCfg?.projectId || '').trim();
  const expectedProjectNumber = String(appletCfg?.messagingSenderId || '').trim();
  const report = {
    googleAuthEnabled,
    hasGoogleServices: false,
    projectMatched: false,
    googleServicesProjectId: '',
    packageMatched: false,
    mobileSdkAppId: '',
    hasWebClient: false,
    webClientId: '',
    injectedWebClient: false,
    sha1Count: 0,
    sha1List: [],
  };

  const googleServicesPath = path.resolve('android/app/google-services.json');
  if (!fs.existsSync(googleServicesPath)) {
    console.warn(
      'android/app/google-services.json not found — native Android Google Sign-In will stay inactive until GOOGLE_SERVICES_JSON_BASE64 secret is set.'
    );
    fs.writeFileSync(path.resolve('android/.native-config-report.json'), JSON.stringify(report, null, 2));
    return;
  }

  report.hasGoogleServices = true;

  try {
    const parsed = JSON.parse(fs.readFileSync(googleServicesPath, 'utf8'));
    const gsProjectId = String(parsed?.project_info?.project_id || '').trim();
    const gsProjectNumber = String(parsed?.project_info?.project_number || '').trim();
    report.googleServicesProjectId = gsProjectId;
    report.projectMatched = Boolean(
      (!expectedProjectId || gsProjectId === expectedProjectId) &&
        (!expectedProjectNumber || gsProjectNumber === expectedProjectNumber)
    );
    if (!report.projectMatched) {
      console.warn(
        `WARNING: google-services.json project (${gsProjectId} / #${gsProjectNumber}) does NOT match firebase-applet-config.json (${expectedProjectId} / #${expectedProjectNumber}). This causes Google Sign-In Error 10!`
      );
    }

    const clients = Array.isArray(parsed.client) ? parsed.client : [];
    const matchingClient = clients.find(
      (c) => c?.client_info?.android_client_info?.package_name === 'com.ludocrown.game'
    );
    if (!matchingClient) {
      console.warn(
        'WARNING: google-services.json does not contain package_name "com.ludocrown.game". Native Google Sign-In may fail.'
      );
    } else {
      report.packageMatched = true;
      report.mobileSdkAppId = String(matchingClient?.client_info?.mobilesdk_app_id || '').trim();
      if (!Array.isArray(matchingClient.oauth_client)) {
        matchingClient.oauth_client = [];
      }

      const androidClients = matchingClient.oauth_client.filter((o) => o?.client_type === 1);
      report.sha1List = Array.from(
        new Set(
          androidClients
            .map((o) => formatSha1Hex(o?.android_info?.certificate_hash))
            .filter(Boolean)
        )
      );
      report.sha1Count = report.sha1List.length;

      let webClientObj = matchingClient.oauth_client.find((o) => o?.client_type === 3 && o?.client_id);
      let hasWebClient = Boolean(webClientObj);

      // Ensure client_type=3 (Web OAuth Client ID) exists so google-services Gradle plugin generates R.string.default_web_client_id
      if (!hasWebClient) {
        const fallbackWebClientId = readWebOAuthClientId();
        if (fallbackWebClientId) {
          webClientObj = {
            client_id: fallbackWebClientId,
            client_type: 3,
          };
          matchingClient.oauth_client.push(webClientObj);
          if (!matchingClient.services) matchingClient.services = {};
          if (!matchingClient.services.appinvite_service) {
            matchingClient.services.appinvite_service = { other_platform_oauth_client: [] };
          }
          if (!Array.isArray(matchingClient.services.appinvite_service.other_platform_oauth_client)) {
            matchingClient.services.appinvite_service.other_platform_oauth_client = [];
          }
          const hasOtherWeb = matchingClient.services.appinvite_service.other_platform_oauth_client.some(
            (o) => o?.client_id === fallbackWebClientId
          );
          if (!hasOtherWeb) {
            matchingClient.services.appinvite_service.other_platform_oauth_client.push({
              client_id: fallbackWebClientId,
              client_type: 3,
            });
          }
          fs.writeFileSync(googleServicesPath, JSON.stringify(parsed, null, 2), 'utf8');
          hasWebClient = true;
          report.injectedWebClient = true;
          console.log(
            `Injected missing Web OAuth Client (client_type=3: ${fallbackWebClientId}) into android/app/google-services.json for R.string.default_web_client_id`
          );
        }
      }

      report.hasWebClient = hasWebClient;
      report.webClientId = String(webClientObj?.client_id || '').trim();
      console.log(
        `Verified google-services.json for com.ludocrown.game (projectMatched=${report.projectMatched}, appId=${report.mobileSdkAppId || 'UNKNOWN'}, analyticsSdk=enabled, webOAuthClient=${hasWebClient}, androidSha1Count=${report.sha1Count}, sha1s=${report.sha1List.join(', ') || 'NONE'})`
      );
      if (report.sha1Count === 0) {
        console.warn(
          'WARNING: google-services.json has NO Android SHA-1 OAuth client (client_type=1). Add BOTH your Upload Key SHA-1 and Google Play App Signing SHA-1 in Firebase Console and re-download google-services.json.'
        );
      } else if (report.sha1Count === 1) {
        console.warn(
          'NOTE: google-services.json has only 1 Android SHA-1. If distributing via Google Play (.aab), also add Google Play App Signing SHA-1 from Play Console -> Setup -> App integrity -> App signing key certificate.'
        );
      }
    }
  } catch (err) {
    console.warn('WARNING: Could not parse android/app/google-services.json:', err?.message || err);
  }

  fs.writeFileSync(path.resolve('android/.native-config-report.json'), JSON.stringify(report, null, 2));

  // Ensure root android/build.gradle has google-services classpath
  const rootGradlePath = path.resolve('android/build.gradle');
  if (fs.existsSync(rootGradlePath)) {
    let rootGradle = fs.readFileSync(rootGradlePath, 'utf8');
    if (!rootGradle.includes('com.google.gms:google-services')) {
      rootGradle = rootGradle.replace(
        /dependencies\s*\{/,
        "dependencies {\n        classpath 'com.google.gms:google-services:4.4.2'"
      );
      fs.writeFileSync(rootGradlePath, rootGradle, 'utf8');
      console.log('Added com.google.gms:google-services classpath to android/build.gradle');
    }
  }

  // Ensure android/app/build.gradle applies google-services plugin when google-services.json exists
  const appGradlePath = path.resolve('android/app/build.gradle');
  if (fs.existsSync(appGradlePath)) {
    let appGradle = fs.readFileSync(appGradlePath, 'utf8');
    if (!appGradle.includes('com.google.gms.google-services')) {
      appGradle += `\napply plugin: 'com.google.gms.google-services'\n`;
      fs.writeFileSync(appGradlePath, appGradle, 'utf8');
      console.log('Applied com.google.gms.google-services plugin in android/app/build.gradle');
    }
  }
}

function configureAndroid() {
  const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
  if (!fs.existsSync(manifestPath)) {
    console.warn('AndroidManifest.xml not found, skipping Android native injection.');
    return;
  }

  let xml = fs.readFileSync(manifestPath, 'utf8');

  // Ensure internet, network state, Android 13+ Advertising ID, and Android 13+ Push Notification permissions
  xml = ensurePermission(xml, 'android.permission.INTERNET');
  xml = ensurePermission(xml, 'android.permission.ACCESS_NETWORK_STATE');
  xml = ensurePermission(xml, 'com.google.android.gms.permission.AD_ID');
  xml = ensurePermission(xml, 'android.permission.POST_NOTIFICATIONS');

  // Security hardening: disable ADB backup extraction and plaintext HTTP traffic
  if (/android:allowBackup="[^"]*"/.test(xml)) {
    xml = xml.replace(/android:allowBackup="[^"]*"/, 'android:allowBackup="false"');
  } else {
    xml = xml.replace('<application', '<application\n        android:allowBackup="false"');
  }
  if (/android:usesCleartextTraffic="[^"]*"/.test(xml)) {
    xml = xml.replace(
      /android:usesCleartextTraffic="[^"]*"/,
      'android:usesCleartextTraffic="false"'
    );
  } else {
    xml = xml.replace('<application', '<application\n        android:usesCleartextTraffic="false"');
  }

  // Inject or update Google AdMob APPLICATION_ID meta-data inside <application>
  const metaTag = `        <meta-data\n            android:name="com.google.android.gms.ads.APPLICATION_ID"\n            android:value="${ANDROID_APP_ID}" />`;
  if (xml.includes('com.google.android.gms.ads.APPLICATION_ID')) {
    xml = xml.replace(
      /<meta-data[\s\S]*?com\.google\.android\.gms\.ads\.APPLICATION_ID[\s\S]*?\/>/,
      metaTag
    );
  } else {
    xml = xml.replace('</application>', `${metaTag}\n    </application>`);
  }

  // Inject Firebase Cloud Messaging default notification icon, accent color, & high-priority channel ID
  if (!xml.includes('com.google.firebase.messaging.default_notification_icon')) {
    const fcmIconMeta = `        <meta-data\n            android:name="com.google.firebase.messaging.default_notification_icon"\n            android:resource="@mipmap/ic_launcher_round" />\n        <meta-data\n            android:name="com.google.firebase.messaging.default_notification_color"\n            android:resource="@color/ic_launcher_background" />`;
    xml = xml.replace('</application>', `${fcmIconMeta}\n    </application>`);
  }
  if (!xml.includes('com.google.firebase.messaging.default_notification_channel_id')) {
    const fcmChannelMeta = `        <meta-data\n            android:name="com.google.firebase.messaging.default_notification_channel_id"\n            android:value="ludo_crown_alerts" />`;
    xml = xml.replace('</application>', `${fcmChannelMeta}\n    </application>`);
  }

  // Inject Android App Links (HTTPS) + Custom URI Scheme (ludocrown://) intent filters on MainActivity
  const rawDeepLinkHost = (process.env.DEEP_LINK_HOST || '').trim().toLowerCase();
  const deepLinkHost = /^[a-z0-9.-]+$/.test(rawDeepLinkHost) && rawDeepLinkHost.includes('.')
    ? rawDeepLinkHost
    : 'gen-lang-client-0829075952.web.app';
  if (!xml.includes('android:scheme="ludocrown"')) {
    const deepLinkFilters = `
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="${deepLinkHost}" android:pathPrefix="/join" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="ludocrown" />
            </intent-filter>
        </activity>`;
    xml = xml.replace('</activity>', deepLinkFilters);
    console.log(
      `Injected Android deep-link intent filters (https://${deepLinkHost}/join & ludocrown://)`
    );
  }

  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log(`Configured Android AdMob App ID in AndroidManifest.xml (${ANDROID_APP_ID})`);
  if (ANDROID_APP_ID.startsWith('ca-app-pub-3940256099942544~')) {
    console.warn(
      'WARNING: AndroidManifest.xml is using Google TEST AdMob App ID (ca-app-pub-3940256099942544~3347511713). Set ADMOB_ANDROID_APP_ID to your live ca-app-pub-7279678697929131~XXXXXXXXXX App ID before uploading to Google Play Store!'
    );
  }

  syncAssetLinksWithPlaySigningSha256();
  installLudoCrownLauncherIcons();
  configureAndroidSystemBarsAndInsets();
  configureAndroidFirebaseGradle();
}

function syncAssetLinksWithPlaySigningSha256() {
  const raw = (process.env.PLAY_SIGNING_SHA256 || '').trim();
  if (!raw) return;
  const cleanHex = raw.replace(/[^a-fA-F0-9]/g, '').toUpperCase();
  if (cleanHex.length !== 64) {
    console.warn('WARNING: PLAY_SIGNING_SHA256 is not a valid 64-hex SHA-256 fingerprint; skipping assetlinks.json merge.');
    return;
  }
  const formatted = cleanHex.match(/.{2}/g).join(':');
  for (const relPath of ['public/.well-known/assetlinks.json', 'dist/.well-known/assetlinks.json']) {
    const absPath = path.resolve(relPath);
    if (!fs.existsSync(absPath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(absPath, 'utf8'));
      if (Array.isArray(parsed) && parsed[0]?.target) {
        const list = Array.isArray(parsed[0].target.sha256_cert_fingerprints)
          ? parsed[0].target.sha256_cert_fingerprints
          : [];
        if (!list.includes(formatted)) {
          list.push(formatted);
          parsed[0].target.sha256_cert_fingerprints = list;
          fs.writeFileSync(absPath, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
          console.log(`Added Play App Signing SHA-256 into ${relPath}`);
        }
      }
    } catch (err) {
      console.warn(`Could not update ${relPath}:`, err?.message || err);
    }
  }
}

function configureIos() {
  const plistPath = path.resolve('ios/App/App/Info.plist');
  if (!fs.existsSync(plistPath)) {
    console.warn('Info.plist not found, skipping iOS native injection.');
    return;
  }

  let plist = fs.readFileSync(plistPath, 'utf8');

  if (!plist.includes('GADApplicationIdentifier')) {
    const iosBlock = `	<key>GADApplicationIdentifier</key>
	<string>${IOS_APP_ID}</string>
	<key>NSUserTrackingUsageDescription</key>
	<string>Ludo Crown uses this permission only if you allow personalized ads; declining still gives you full gameplay with non-personalized ads.</string>
	<key>SKAdNetworkItems</key>
	<array>
		<dict>
			<key>SKAdNetworkIdentifier</key>
			<string>cstr6suwn9.skadnetwork</string>
		</dict>
	</array>
`;
    const lastDictIdx = plist.lastIndexOf('</dict>');
    if (lastDictIdx !== -1) {
      plist = plist.slice(0, lastDictIdx) + iosBlock + plist.slice(lastDictIdx);
    }
  }

  // If GoogleService-Info.plist was supplied, wire REVERSED_CLIENT_ID URL scheme for Google Sign-In
  const googlePlistPath = path.resolve('ios/App/App/GoogleService-Info.plist');
  if (fs.existsSync(googlePlistPath)) {
    const googlePlist = fs.readFileSync(googlePlistPath, 'utf8');
    const match = googlePlist.match(
      /<key>REVERSED_CLIENT_ID<\/key>\s*<string>([^<]+)<\/string>/
    );
    const reversedClientId = match?.[1]?.trim();
    if (reversedClientId && !plist.includes(reversedClientId)) {
      const urlTypeBlock = `	<key>CFBundleURLTypes</key>
	<array>
		<dict>
			<key>CFBundleTypeRole</key>
			<string>Editor</string>
			<key>CFBundleURLSchemes</key>
			<array>
				<string>${reversedClientId}</string>
			</array>
		</dict>
	</array>
`;
      const lastDictIdx = plist.lastIndexOf('</dict>');
      if (lastDictIdx !== -1) {
        plist = plist.slice(0, lastDictIdx) + urlTypeBlock + plist.slice(lastDictIdx);
        console.log('Injected Google Sign-In REVERSED_CLIENT_ID URL scheme into iOS Info.plist');
      }
    }
  }

  fs.writeFileSync(plistPath, plist, 'utf8');
  console.log(`Configured iOS AdMob App ID & ATT keys in Info.plist (${IOS_APP_ID})`);
}

if (target === 'android' || target === 'all') configureAndroid();
if (target === 'ios' || target === 'all') configureIos();
