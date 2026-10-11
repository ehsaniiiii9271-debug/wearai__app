import re

with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'r') as f:
    content = f.read()

content = content.replace(
'''                onNavigateToSellerDashboard = {
                    navController.navigate("seller_dashboard")
                },
                onNavigateToPaywall = {
                    navController.navigate("paywall")
                },
                onNavigateToMetaAi = {
                    navController.navigate("meta_ai")
                }''',
'''                onNavigateToSellerDashboard = {
                    navController.navigate("seller_dashboard")
                },
                onNavigateToPaywall = {
                    navController.navigate("paywall")
                }'''
)

with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'w') as f:
    f.write(content)
