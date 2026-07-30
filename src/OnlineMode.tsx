import { FormEvent, useEffect, useMemo, useState } from "react";
import { onlineConfigured, supabase } from "./supabase";

type Room = {
  id: string;
  code: string;
  status: "waiting" | "playing" | "finished";
  host_id: string;
  crime: string | null;
  clue: string | null;
  winner: string | null;
};
type Player = { user_id: string; name: string; is_ready: boolean };
type Secret = { role: string; alibi: string; anchor: string };
type Message = { id: number; user_id: string; player_name: string; body: string; kind: string; created_at: string };

export default function OnlineMode({ onBack }: { onBack: () => void }) {
  const [name, setName] = useState(localStorage.getItem("alibi-name") || "");
  const [code, setCode] = useState("");
  const [userId, setUserId] = useState("");
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [secret, setSecret] = useState<Secret | null>(null);
  const [message, setMessage] = useState("");
  const [selectedVote, setSelectedVote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const me = players.find((player) => player.user_id === userId);
  const isHost = room?.host_id === userId;
  const canStart = isHost && players.length >= 4;
  const suspects = useMemo(() => players.filter((player) => player.user_id !== userId), [players, userId]);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    client.auth.getSession().then(async ({ data }) => {
      const session = data.session || (await client.auth.signInAnonymously()).data.session;
      if (session) setUserId(session.user.id);
    });
  }, []);

  useEffect(() => {
    if (!room || !supabase || !userId) return;
    const client = supabase;
    void refresh(room.id);
    const channel = client
      .channel(`room-${room.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_rooms", filter: `id=eq.${room.id}` }, () => void refresh(room.id))
      .on("postgres_changes", { event: "*", schema: "public", table: "room_players", filter: `room_id=eq.${room.id}` }, () => void refresh(room.id))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages", filter: `room_id=eq.${room.id}` }, () => void refresh(room.id))
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [room?.id, userId]);

  async function refresh(roomId: string) {
    if (!supabase) return;
    const [{ data: nextRoom }, { data: nextPlayers }, { data: nextMessages }, { data: nextSecret }] = await Promise.all([
      supabase.from("game_rooms").select("*").eq("id", roomId).single(),
      supabase.from("room_players").select("user_id,name,is_ready").eq("room_id", roomId).order("joined_at"),
      supabase.from("room_messages").select("*").eq("room_id", roomId).order("created_at").limit(100),
      supabase.from("player_secrets").select("role,alibi,anchor").eq("room_id", roomId).eq("user_id", userId).maybeSingle(),
    ]);
    if (nextRoom) setRoom(nextRoom as Room);
    setPlayers((nextPlayers || []) as Player[]);
    setMessages((nextMessages || []) as Message[]);
    setSecret((nextSecret as Secret | null) || null);
  }

  async function enter(kind: "create" | "join" | "match") {
    if (!supabase || !name.trim()) return;
    setBusy(true); setError("");
    localStorage.setItem("alibi-name", name.trim());
    const rpc =
      kind === "create"
        ? supabase.rpc("create_game_room", { p_name: name.trim() })
        : kind === "join"
          ? supabase.rpc("join_game_room", { p_code: code.trim().toUpperCase(), p_name: name.trim() })
          : supabase.rpc("find_online_match", { p_name: name.trim() });
    const { data, error: rpcError } = await rpc;
    if (rpcError) setError(rpcError.message);
    else if (data) await refresh(String(data));
    setBusy(false);
  }

  async function startGame() {
    if (!supabase || !room) return;
    setBusy(true);
    const { error: rpcError } = await supabase.rpc("start_online_game", { p_room_id: room.id });
    if (rpcError) setError(rpcError.message);
    await refresh(room.id);
    setBusy(false);
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !room || !me || !message.trim()) return;
    const body = message.trim().slice(0, 500);
    setMessage("");
    const { data, error: sendError } = await supabase.from("room_messages").insert({
      room_id: room.id,
      user_id: userId,
      player_name: me.name,
      body,
      kind: "chat",
    }).select().single();
    if (sendError) {
      setMessage(body);
      setError(`Message failed: ${sendError.message}`);
      return;
    }
    if (data) {
      setMessages((current) =>
        current.some((item) => item.id === data.id)
          ? current
          : [...current, data as Message],
      );
    }
    await refresh(room.id);
  }

  async function vote() {
    if (!supabase || !room || !selectedVote) return;
    setBusy(true);
    const { error: rpcError } = await supabase.rpc("cast_online_vote", { p_room_id: room.id, p_suspect_id: selectedVote });
    if (rpcError) setError(rpcError.message);
    await refresh(room.id);
    setBusy(false);
  }

  if (!onlineConfigured) {
    return (
      <main>
        <header><div><span className="eyebrow">ONLINE MODE</span><h1>The Alibi</h1></div></header>
        <section className="machine center">
          <h2>Online mode is ready to connect.</h2>
          <p>The game needs its free Supabase project keys before matchmaking and chat can go live.</p>
          <button className="primary" onClick={onBack}>Back to modes</button>
        </section>
      </main>
    );
  }

  if (!room) {
    return (
      <main>
        <header><div><span className="eyebrow">ONLINE MODE</span><h1>The Alibi</h1></div><button onClick={onBack}>Back</button></header>
        <section className="machine">
          <p className="step">CHOOSE HOW TO PLAY</p>
          <h2>Enter the investigation.</h2>
          <label className="field">Your name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={18} /></label>
          <button className="primary" disabled={busy || !name.trim()} onClick={() => enter("match")}>Find public match</button>
          <button className="secondary" disabled={busy || !name.trim()} onClick={() => enter("create")}>Create private room</button>
          <div className="join-row">
            <input placeholder="ROOM CODE" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} />
            <button disabled={busy || code.length < 4 || !name.trim()} onClick={() => enter("join")}>Join</button>
          </div>
          {error && <p className="error">{error}</p>}
        </section>
      </main>
    );
  }

  return (
    <main>
      <header>
        <div><span className="eyebrow">ONLINE ROOM · {room.code}</span><h1>The Alibi</h1></div>
        <span className="phase-label">{room.status}</span>
      </header>
      <section className="online-layout">
        <div className="machine">
          {room.status === "waiting" ? (
            <>
              <p className="step">LOBBY · {players.length}/8</p>
              <h2>Waiting for suspects.</h2>
              <p>Share code <strong>{room.code}</strong>. Public matchmaking fills open seats automatically.</p>
              <div className="player-list">{players.map((p) => <div className="player" key={p.user_id}><span>{p.name}</span><small>{p.user_id === room.host_id ? "HOST" : "READY"}</small></div>)}</div>
              {isHost ? <button className="primary" disabled={!canStart || busy} onClick={startGame}>Start with {players.length} players</button> : <p>The host starts when at least four players arrive.</p>}
            </>
          ) : (
            <>
              <p className="step">{room.status === "finished" ? "CASE CLOSED" : "ACTIVE CASE"}</p>
              <h2>{room.crime}</h2>
              {secret && <div className={`role ${secret.role === "Culprit" ? "danger" : ""}`}><small>YOUR ROLE</small><h2>{secret.role}</h2></div>}
              {secret && <><p className="fact">{secret.alibi}</p><div className="note"><small>ALIBI ANCHOR</small><strong>{secret.anchor}</strong></div></>}
              {room.clue && <div className="clues"><p>CLUE: {room.clue}</p></div>}
              {room.status === "playing" && (
                <div className="online-vote">
                  <small>PRIVATE VOTE</small>
                  <select value={selectedVote} onChange={(e) => setSelectedVote(e.target.value)}>
                    <option value="">Choose a suspect</option>
                    {suspects.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
                  </select>
                  <button disabled={!selectedVote || busy} onClick={vote}>Lock vote</button>
                </div>
              )}
              {room.status === "finished" && <div className="reveal"><small>WINNER</small><strong>{room.winner}</strong></div>}
            </>
          )}
        </div>
        <aside className="chat-panel">
          <div className="chat-log">
            {messages.length === 0 && <p className="muted">The room is quiet.</p>}
            {messages.map((item) => <div className="chat-message" key={item.id}><strong>{item.player_name}</strong><p>{item.body}</p></div>)}
          </div>
          <form onSubmit={sendMessage}><input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Type your message…" maxLength={500} /><button>Send</button></form>
        </aside>
      </section>
      {error && <p className="error">{error}</p>}
    </main>
  );
}
