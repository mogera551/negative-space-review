# K-14 K-38 K-44 K-13: dump generated transition CSS
import re, urllib.request
def get(p): return urllib.request.urlopen('http://127.0.0.1:4321' + p).read().decode()
a = get('/anim')
for m in re.finditer(r'::view-transition-(old|new)\((astro-[a-z0-9]+-[23])\) \{([^}]*)\}', a):
    if '[data-astro-transition=back]' in a[m.start()-30:m.start()]: continue
    print('/anim', m.group(1), m.group(2), ' '.join(m.group(3).split()))
print('/anim view-transition-name count:', len(re.findall(r'view-transition-name', a)))
h = get('/a')
print('/a data-astro-transition-scope count:', h.count('data-astro-transition-scope'), ' view-transition-name count:', h.count('view-transition-name'))
n = get('/none')
for m in re.finditer(r'(\S*::view-transition-(old|new|group)\(([^)]*)\)) \{([^}]*)\}', n):
    print('/none', m.group(1), ' '.join(m.group(4).split()))
