const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', 'utf8');
code = code.replace(
    'val businessPlans = listOf(',
    'val businessPlans = listOf(\n    SubPlan("business_test", "Test Plan (Temporary)", "$1.00 / month", "For testing payments"),'
);
fs.writeFileSync('app/src/main/java/com/example/ui/screens/PaywallScreen.kt', code);
