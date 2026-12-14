import sys, csv, hashlib
R = [
("T-01","通信路(MCP)","rendererFunctionResponse を待つ(エージェント)","(b) 応答は別の tools/call(a2ui_function_response)で届く。受けたサーバーがその id を知らない(状態を持たないサーバー、別のインスタンス、再起動の後)","黙っている","Server that issued functionCallId とだけある"),
("T-02","通信路(MCP)","rendererFunctionResponse を待つ(エージェント)","(b) a2ui_function_response の呼び出しそのものが失敗する","根拠あり","logging locally if the reply invocation fails。送り直さないので、エージェント側は W-06 と同じになる"),
("T-03","通信路(A2A)","rendererFunctionResponse を待つ(エージェント)","(b) 待っている間に A2A のタスクが完了する、取り消される。応答をどのタスクに付けて送るか","黙っている","A2A の文書は DataPart の形と metadata だけを決めている"),
("T-04","通信路(MCP)","agentFunctionResponse を待つ(レンダラー)","(b) 完了した結果に、対応する agentFunctionResponse が入っていない","根拠あり","MUST be treated by the client as a transport failure"),
("T-05","通信路(MCP)","agentFunctionResponse を待つ(レンダラー)","(b) ある呼び出しの結果に、別の待ち中の id の agentFunctionResponse が入っている。その後、その id 自身の結果には応答がない","黙っている","受け入れる範囲は (UI session, MCP server) とだけある"),
("T-06","通信路(MCP)","agentFunctionResponse と action の後(レンダラー)","(b) tools/call が input_required を返す","根拠あり","ホストが答えてやり直すか、きれいに失敗させる"),
("T-07","通信路(MCP)","action を送った後(レンダラー)","(b) サーバーが a2ui_action を持っていない","根拠あり","ホストの会話に渡すか、手元でエラーにする。ほかのサーバーには送らない"),
("T-08","通信路(MCP)","表示した後(エージェント)","(b) 利用者がサーフェスを閉じる。エージェントに知らせるか","黙っている","closed by the user という言葉だけが MCP の文書にある"),
("T-09","通信路(MCP)","サーフェスの世代","テンプレートの差し替えで同じ surfaceId を暗黙に消して作り直す × 進行中の a2ui_action、a2ui_call_function、callRendererFunction","黙っている","implicitly deleting the existing surface before createSurface"),
("T-10","通信路(MCP)","callMcpTool の結果を待つ(レンダラー)","(b) 古い呼び出しの応答が、新しい呼び出しが始まった後に届く","根拠あり","latest-call-wins。targetDataPath は上書きしない。応答に入った A2UI メッセージは到着順に当てる"),
("T-11","通信路(A2A)","ストリームを受ける","(b) data が配列でない。1 つのメッセージに A2UI の DataPart が複数ある","黙っている","It MUST be an array of messages。受け手の動きがない"),
]
out = sys.argv[1]
with open(out, "w", newline="") as f:
    w = csv.writer(f, delimiter="\t", lineterminator="\n")
    w.writerow(["ID","出どころ","場所","ずらした条件","固定時の分類","根拠または問い"])
    for r in R: w.writerow(r)
print(len(R), hashlib.sha256(open(out,"rb").read()).hexdigest())
