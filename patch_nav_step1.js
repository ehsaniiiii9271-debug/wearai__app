const fs = require('fs');
let code = fs.readFileSync('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'utf8');

const step1Old = `        composable("tryon_step1") {
            TryOnStep1Screen(
                viewModel = tryOnViewModel,
                onNext = {
                    navController.navigate("tryon_step2")
                },`;

const step1New = `        composable("tryon_step1") {
            TryOnStep1Screen(
                viewModel = tryOnViewModel,
                onNext = {
                    if (tryOnViewModel.clothingPhotoUri.value != null) {
                        navController.navigate("processing")
                    } else {
                        navController.navigate("tryon_step2")
                    }
                },`;

code = code.replace(step1Old, step1New);
fs.writeFileSync('app/src/main/java/com/example/ui/navigation/NavGraph.kt', code);
