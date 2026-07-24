import re

with open('app/src/main/java/com/example/data/ReferralRepository.kt', 'r') as f:
    content = f.read()

pattern = re.compile(r'            // Check how many codes this user has generated\n            val snapshot = referralsCollection\.whereEqualTo\("creatorUid", creatorUid\)\.get\(\)\.await\(\)\n            if \(snapshot\.documents\.size >= 50\) \{\n                return Result\.failure\(Exception\("You have reached the maximum limit of 50 referral codes\."\)\)\n            \}')
content = pattern.sub('', content)

with open('app/src/main/java/com/example/data/ReferralRepository.kt', 'w') as f:
    f.write(content)
