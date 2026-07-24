with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

idx1 = content.find("    fun createPaymentInvoice")
idx2 = content.find("    fun saveInstagramPageId")

if idx1 != -1 and idx2 != -1:
    content = content[:idx1] + content[idx2:]

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
