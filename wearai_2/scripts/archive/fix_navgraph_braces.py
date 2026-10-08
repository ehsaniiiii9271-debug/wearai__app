with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'r') as f:
    lines = f.readlines()

# Keep up to line 193, then add '    }\n}'
new_lines = lines[:193] + ['    }\n', '}\n']

with open('app/src/main/java/com/example/ui/navigation/NavGraph.kt', 'w') as f:
    f.writelines(new_lines)
