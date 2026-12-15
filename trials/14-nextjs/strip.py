import sys,re
for f in sys.argv[1:]:
    t=open(f).read()
    # drop js/jsx switcher duplicates
    t=re.sub(r'```(js|jsx)[^\n]*switcher[^\n]*\n.*?\n```\n?','',t,flags=re.S)
    print(f"===== {f}\n{t}")
