with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "r") as f:
    content = f.read()

idx = content.find("    private suspend fun verifyTronTransaction")
if idx != -1:
    end_idx = content.find("    fun createPaymentInvoice", idx)
    if end_idx == -1:
        end_idx = content.find("    fun submitPaymentClaim", idx)
    if end_idx == -1:
        end_idx = content.find("    fun saveInstagramPageId", idx)
    
    if end_idx != -1:
        content = content[:idx] + content[end_idx:]
    else:
        # Just find the last '}'
        # since verifyTronTransaction was near the end
        pass

with open("app/src/main/java/com/example/ui/screens/TryOnViewModel.kt", "w") as f:
    f.write(content)
