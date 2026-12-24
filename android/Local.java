package top.bygxsj.ysjy;
import fi.iki.elonen.NanoHTTPD;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import static fi.iki.elonen.NanoHTTPD.Response.Status.*;

public class Local extends NanoHTTPD {
  public interface Rank { String run(JSONArray items,String query,boolean opening) throws Exception; }
  final File root;
  final String key;
  final Rank rank;
  volatile String last="等待吃药机连接";
  Local(File root,String key,Rank rank){
    super("127.0.0.1",8787);
    this.root=root;this.key=key;this.rank=rank;
  }
  static JSONObject obj(Object... kv) throws JSONException {
    JSONObject o=new JSONObject();
    for(int i=0;i<kv.length;i+=2)o.put((String)kv[i],kv[i+1]);
    return o;
  }
  JSONObject tool(String name,String desc,String field) throws Exception {
    JSONObject props=obj("personId",obj("type","string","description","角色固定编号，例如 role01"));
    JSONArray required=new JSONArray().put("personId");
    if(field!=null){props.put(field,obj("type","string","description",field.equals("text")?"记忆正文":"当前话题"));required.put(field);}
    return obj("name",name,"description",desc,"inputSchema",obj("type","object","properties",props,"required",required));
  }
  interface Events {void record(String who,String tool,String detail,boolean success);}
  Events events;
  long started=System.currentTimeMillis();
  volatile long contact;
  synchronized String call(JSONObject p) throws Exception {
    String tool=p.getString("name"),who=p.getJSONObject("arguments").getString("personId");
    if(!valid(who))throw new IOException();
    String result;
    try{ result=process(p); }
    catch(Exception e){if(events!=null)events.record(who,tool,"失败",false);throw e;}
    String detail=tool.equals("write_memory")?result:"返回 "+new JSONArray(result).length()+" 条";
    if(events!=null)events.record(who,tool,detail,true);
    last=who+" · "+detail;return result;
  }
  static boolean valid(String who){return who.matches("[\\p{L}\\p{N}_.-]{1,64}");}
  String process(JSONObject p) throws Exception {
    String name=p.getString("name");JSONObject args=p.getJSONObject("arguments");
    String who=args.getString("personId");
    if(!who.matches("[\\p{L}\\p{N}_.-]{1,64}"))throw new IOException();
    Path path=new File(root,"role-"+who+".json").toPath();
    JSONArray a=Files.exists(path)?new JSONArray(new String(Files.readAllBytes(path),StandardCharsets.UTF_8)):new JSONArray();
    if(name.equals("write_memory")){
      String text=args.getString("text").trim();
      if(text.isEmpty()||text.length()>800)throw new IOException();
      for(int i=0;i<a.length();i++)if(text.equals(a.getJSONObject(i).getString("text")))return "已保存，重复内容已跳过";
      a.put(obj("id",UUID.randomUUID().toString(),"createdAt",System.currentTimeMillis(),"tier",text.length()<=300?"long":"short","text",text));
      save(path,a);
      last="写入成功 · 本角色共 "+a.length()+" 条";return "已保存";
    }
    boolean opening=name.equals("session_start");
    if(!opening&&!name.equals("search_memories"))throw new IOException();
    String answer=rank.run(expand(a),opening?"":args.getString("query"),opening);
    last=(opening?"开场读取":"话题检索")+"成功";return answer;
  }
  static void save(Path path,JSONArray a)throws Exception{
      byte[] data=a.toString().getBytes(StandardCharsets.UTF_8);
      if(data.length>6000000)throw new IOException();
      Path tmp=path.resolveSibling(path.getFileName()+".tmp");
      Files.write(tmp,data,StandardOpenOption.CREATE,StandardOpenOption.TRUNCATE_EXISTING,StandardOpenOption.WRITE,StandardOpenOption.SYNC);
      Files.move(tmp,path,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
  }
  static JSONArray expand(JSONArray rows)throws Exception{
    JSONArray result=new JSONArray();
    for(int i=0;i<rows.length();i++){
      JSONObject row=rows.getJSONObject(i),analysis=row.optJSONObject("analysis");
      JSONArray events=analysis==null?null:analysis.optJSONArray("events");
      if(events==null||events.length()==0){result.put(row);continue;}
      for(int j=0;j<events.length();j++){
        JSONObject ev=events.getJSONObject(j);
        ev.put("id",row.getString("id")+"-"+j).put("tier",row.getString("tier")).put("createdAt",row.getLong("createdAt"));
        result.put(ev);
      }
    }
    return result;
  }
  Response reply(Response.Status status,String value){
    Response r=newFixedLengthResponse(status,"application/json; charset=utf-8",value);
    r.addHeader("Access-Control-Allow-Origin","*");r.addHeader("Access-Control-Allow-Headers","Authorization,Content-Type,Accept,MCP-Protocol-Version,Mcp-Session-Id");
    r.addHeader("Access-Control-Allow-Methods","POST, OPTIONS");r.addHeader("Connection","close");return r;
  }
  public Response serve(IHTTPSession s){
    try{
      if(!s.getUri().equals("/mcp"))return reply(NOT_FOUND,"");
      if(s.getMethod()==Method.OPTIONS)return reply(NO_CONTENT,"");
      String auth=s.getHeaders().get("authorization");
      if(auth!=null&&auth.startsWith("Bearer "))auth=auth.substring(7);
      if(auth==null||!MessageDigest.isEqual(key.getBytes("UTF-8"),auth.getBytes("UTF-8"))){last="密钥不匹配";return reply(UNAUTHORIZED,"");}
      if(s.getMethod()!=Method.POST)return reply(METHOD_NOT_ALLOWED,"");
      int n=Integer.parseInt(s.getHeaders().get("content-length"));if(n<1||n>131072)return reply(BAD_REQUEST,"");
      byte[] b=new byte[n];new DataInputStream(s.getInputStream()).readFully(b);
      JSONObject q=new JSONObject(new String(b,"UTF-8"));String method=q.getString("method");contact=System.currentTimeMillis();
      if(!q.has("id"))return reply(ACCEPTED,"");
      JSONObject res=obj("jsonrpc","2.0","id",q.get("id"));Object result;
      switch(method){
        case "initialize":
          String v=q.getJSONObject("params").optString("protocolVersion");
          if(!Arrays.asList("2024-11-05","2025-03-26","2025-06-18","2025-11-25").contains(v))v="2025-06-18";
          result=obj("protocolVersion",v,"serverInfo",obj("name","ysjy","version","1.1.0"),"capabilities",obj("tools",obj()));last="握手成功 · 等待角色调用";break;
        case "ping":result=obj();break;
        case "tools/list":result=obj("tools",new JSONArray().put(tool("session_start","开场读取",null)).put(tool("search_memories","检索记忆","query")).put(tool("write_memory","写入记忆，最多800字","text")));last="已读取工具列表";break;
        case "tools/call":
          try{result=obj("content",new JSONArray().put(obj("type","text","text",call(q.getJSONObject("params")))));}
          catch(Exception e){last="调用失败，请检查角色编号、正文长度、存储空间及系统 WebView";result=obj("isError",true,"content",new JSONArray().put(obj("type","text","text",last)));}break;
        default:return reply(OK,res.put("error",obj("code",-32601,"message","Method not found")).toString());
      }
      return reply(OK,res.put("result",result).toString());
    }catch(Exception e){last="请求格式不兼容";return reply(BAD_REQUEST,"{}");}
  }
}
