import re

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "r") as f:
    content = f.read()

# Update SubPlan
old_subplan = """data class SubPlan(
    val id: String,
    val title: String,
    val priceText: String,
    val captionText: String,
    val badgeText: String? = null
)"""
new_subplan = """data class SubPlan(
    val id: String,
    val title: String,
    val priceText: String,
    val captionText: String,
    val badgeText: String? = null,
    val originalPriceText: String? = null
)"""
content = content.replace(old_subplan, new_subplan)

# Add original price text to SubPlans
old_business = """val businessPlans = listOf(
    SubPlan("business_test", "Test Plan (Temporary)", "FREE", "For testing payments"),
    SubPlan("business_starter", "Business Starter", "$14 / month", "Includes 50 Premium Codes", "30% OFF"),
    SubPlan("business_growth", "Business Growth", "$28 / month", "Includes 150 Premium Codes", "30% OFF"),
    SubPlan("business_pro", "Business Pro", "$49 / month", "Includes 400 Premium Codes", "30% OFF"),
    SubPlan("business_enterprise", "Business Enterprise", "$84 / month", "Includes 1000 Premium Codes", "30% OFF")
)"""
new_business = """val businessPlans = listOf(
    SubPlan("business_test", "Test Plan (Temporary)", "FREE", "For testing payments", originalPriceText = "$1 / month"),
    SubPlan("business_starter", "Business Starter", "$14 / month", "Includes 50 Premium Codes", "30% OFF", originalPriceText = "$20 / month"),
    SubPlan("business_growth", "Business Growth", "$28 / month", "Includes 150 Premium Codes", "30% OFF", originalPriceText = "$40 / month"),
    SubPlan("business_pro", "Business Pro", "$49 / month", "Includes 400 Premium Codes", "30% OFF", originalPriceText = "$70 / month"),
    SubPlan("business_enterprise", "Business Enterprise", "$84 / month", "Includes 1000 Premium Codes", "30% OFF", originalPriceText = "$120 / month")
)"""
content = content.replace(old_business, new_business)

# Update PlanCard Call
old_plancard_call = """                            priceText = plan.priceText,
                            captionText = plan.captionText,
                            isSelected = currentSelectedIndex == index,
                            hasBadge = plan.badgeText != null,
                            badgeText = plan.badgeText ?: "",
                            onClick = {"""
new_plancard_call = """                            priceText = plan.priceText,
                            captionText = plan.captionText,
                            isSelected = currentSelectedIndex == index,
                            hasBadge = plan.badgeText != null,
                            badgeText = plan.badgeText ?: "",
                            originalPriceText = plan.originalPriceText,
                            onClick = {"""
content = content.replace(old_plancard_call, new_plancard_call)

# Update PlanCard Signature
old_plancard_sig = """fun PlanCard(
    title: String,
    priceText: String,
    captionText: String,
    isSelected: Boolean,
    hasBadge: Boolean,
    badgeText: String,
    onClick: () -> Unit
) {"""
new_plancard_sig = """fun PlanCard(
    title: String,
    priceText: String,
    captionText: String,
    isSelected: Boolean,
    hasBadge: Boolean,
    badgeText: String,
    originalPriceText: String? = null,
    onClick: () -> Unit
) {"""
content = content.replace(old_plancard_sig, new_plancard_sig)

# Update PlanCard Price
old_price = """                                Text(
                    text = priceText,
                    style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold),
                    color = MaterialTheme.colorScheme.onSurface
                )"""
new_price = """                                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = priceText,
                        style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold),
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    if (originalPriceText != null) {
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = originalPriceText,
                            style = MaterialTheme.typography.titleMedium.copy(
                                fontWeight = FontWeight.Bold,
                                textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough
                            ),
                            color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)
                        )
                    }
                }"""
content = content.replace(old_price, new_price)

with open("app/src/main/java/com/example/ui/screens/PaywallScreen.kt", "w") as f:
    f.write(content)
