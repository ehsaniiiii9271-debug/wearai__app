const fs = require('fs');
const file = 'app/src/main/AndroidManifest.xml';
let xml = fs.readFileSync(file, 'utf8');

const perms = `
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
`;

xml = xml.replace('<application', perms + '<application');

const service = `
        <service
            android:name=".services.FloatingWidgetService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="mediaProjection" />
        <activity
            android:name=".ui.screens.ScreenCaptureActivity"
            android:theme="@android:style/Theme.Translucent.NoTitleBar"
            android:exported="false" />
`;

xml = xml.replace('</application>', service + '</application>');

fs.writeFileSync(file, xml);
