package com.aistudio.fitmirror.qwertx.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkColorScheme = darkColorScheme(
    primary = NebulaPink,
    secondary = NebulaPink,
    tertiary = CosmicPurple,
    background = DeepSpaceBlue,
    surface = DeepSpaceBlue,
    onPrimary = Color.Black,
    onSecondary = Color.Black,
    onTertiary = Color.White,
    onBackground = StarWhite,
    onSurface = StarWhite,
    surfaceVariant = GlassSurface,
    onSurfaceVariant = StarWhite
)

private val LightColorScheme = lightColorScheme(
    primary = FashionPurple,
    secondary = FashionPink,
    tertiary = FashionGold,
    background = FashionBgLight,
    surface = FashionCardBgLight,
    onPrimary = Color.White,
    onSecondary = Color.White,
    onTertiary = Color.White,
    onBackground = FashionTextDark,
    onSurface = FashionTextDark,
    surfaceVariant = Color(0xFFE2E8F0),
    onSurfaceVariant = FashionTextGray
)

@Composable
fun MyApplicationTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    dynamicColor: Boolean = false, 
    content: @Composable () -> Unit,
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content
    )
}
