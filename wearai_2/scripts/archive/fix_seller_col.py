with open("app/src/main/java/com/example/ui/screens/SellerDashboardScreen.kt", "r") as f:
    content = f.read()

bad_content = """    ) { padding ->
        val sellerId by ScannedState.sellerId.collectAsState()
        OutlinedTextField(
            value = sellerId,
            onValueChange = { ScannedState.sellerId.value = it },
            label = { Text("Your Instagram Page ID (e.g. @zara)") },
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)
        )
        
        if (sellerProducts.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize().padding(bottom = padding.calculateBottomPadding()), contentAlignment = Alignment.Center) {
                Text("No products yet. Click + to add.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize().padding(bottom = padding.calculateBottomPadding()),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {"""

good_content = """    ) { padding ->
        Column(modifier = Modifier.fillMaxSize().padding(padding)) {
            val sellerId by ScannedState.sellerId.collectAsState()
            OutlinedTextField(
                value = sellerId,
                onValueChange = { ScannedState.sellerId.value = it },
                label = { Text("Your Instagram Page ID (e.g. @zara)") },
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)
            )
            
            if (sellerProducts.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize().weight(1f), contentAlignment = Alignment.Center) {
                    Text("No products yet. Click + to add.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize().weight(1f),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {"""
content = content.replace(bad_content, good_content)

# We need to add one more closing brace for the Column!
# Wait, the end of the LazyColumn block:
end_col_find = """                }
            }
        }
    }
}

@Composable
fun ProductCard"""
end_col_replace = """                }
            }
        }
    }
}

@Composable
fun ProductCard"""
# No, let's just append the brace before the final brace of SellerDashboardScreen
import re
content = re.sub(r'        }\n    }\n}\n\n@Composable\nfun ProductCard', '        }\n    }\n    }\n}\n\n@Composable\nfun ProductCard', content)

with open("app/src/main/java/com/example/ui/screens/SellerDashboardScreen.kt", "w") as f:
    f.write(content)
