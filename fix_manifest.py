with open("app/src/main/AndroidManifest.xml", "r") as f:
    content = f.read()

import re
content = re.sub(r'<uses-permission android:name="android\.permission\.SYSTEM_ALERT_WINDOW" />', '', content)
content = re.sub(r'<uses-permission android:name="android\.permission\.FOREGROUND_SERVICE" />', '', content)
content = re.sub(r'<uses-permission android:name="android\.permission\.FOREGROUND_SERVICE_MEDIA_PROJECTION" />', '', content)
content = re.sub(r'<service[\s\S]*?/>', '', content)

with open("app/src/main/AndroidManifest.xml", "w") as f:
    f.write(content)
