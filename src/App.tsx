import { useEffect, useMemo, useState } from "react";
import OnlineMode from "./OnlineMode";
import "./globals.css";

type Mode = "quick" | "hunt";
type Role = "Culprit" | "Innocent" | "Detective";
type Phase =
  | "setup"
  | "case"
  | "handoff"
  | "secret"
  | "questions"
  | "discussion"
  | "vote"
  | "detectivePick"
  | "roundResult"
  | "result";

type Assignment = {
  name: string;
  role: Role;
  alibi: string;
  anchor: string;
  complication: string;
  active: boolean;
};

type CaseFile = {
  crime: string;
  time: string;
  locations: string[];
  activities: string[];
  details: string[];
  clues: string[];
};

const CASES: CaseFile[] = [
  {
    crime: "Someone stole the principal's pet snake.",
    time: "9:00 PM",
    locations: ["the kitchen", "the gym", "the hallway", "the library", "the courtyard"],
    activities: ["cleaning up a spill", "looking for a charger", "returning a book", "making tea"],
    details: ["the clock was five minutes fast", "the lights flickered", "a window was open"],
    clues: ["A red thread was found nearby.", "Someone heard a metal door slam.", "The thief knew where the spare key was."],
  },
  {
    crime: "Someone replaced the birthday cake with a cardboard fake.",
    time: "7:30 PM",
    locations: ["the balcony", "the kitchen", "the garden", "the living room", "the garage"],
    activities: ["wrapping a present", "searching for candles", "taking a phone call", "moving chairs"],
    details: ["music was playing upstairs", "the back door was unlocked", "the dog barked twice"],
    clues: ["There was blue icing on a doorknob.", "A chair had been moved.", "The fake cake smelled like paint."],
  },
  {
    crime: "Someone released forty pigeons inside the museum.",
    time: "11:15 PM",
    locations: ["the gift shop", "the east gallery", "the roof", "the café", "the loading dock"],
    activities: ["counting postcards", "looking for a lost coat", "taking photos", "fixing a loose sign"],
    details: ["the alarm briefly beeped", "someone dropped a coin", "the elevator was stuck"],
    clues: ["A silver key was left behind.", "A witness smelled popcorn.", "A roof-access badge was used."],
  },
  {
    crime: "Someone deleted the final episode of everyone's favorite show.",
    time: "8:45 PM",
    locations: ["the server room", "the lounge", "the parking lot", "the office", "the stairwell"],
    activities: ["restarting the Wi-Fi", "ordering dinner", "printing a document", "looking for headphones"],
    details: ["a soda can rolled past", "the lights went out", "someone sneezed nearby"],
    clues: ["A half-finished soda was found.", "The lights flickered twice.", "The password had been written on paper."],
  },
];

const COMPLICATIONS = [
  "You cannot mention food.",
  "Protect your alibi partner unless they contradict you.",
  "Work the word “sandwich” into one answer.",
  "You heard a strange noise but cannot identify it.",
  "You lost track of five minutes.",
  "You are hiding an embarrassing detail unrelated to the crime.",
];

const QUESTIONS = [
  "Where were you, and who was close enough to see you?",
  "What were you doing immediately before the crime?",
  "Which exact detail should your alibi partner remember?",
  "Whose story sounds least believable—and why?",
];

const PUNISHMENTS = [
  "Give a dramatic villain speech.",
  "Talk like a detective for the next round.",
  "Let the group give you a ridiculous nickname.",
  "Re-enact the crime in slow motion.",
  "Do ten seconds of suspicious dancing.",
];

function shuffled<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}

export default function Home() {
  const [experience, setExperience] = useState<"choose" | "local" | "online">("choose");
  const [phase, setPhase] = useState<Phase>("setup");
  const [players, setPlayers] = useState(["Alex", "Sam", "Jordan"]);
  const [draftName, setDraftName] = useState("");
  const [mode, setMode] = useState<Mode>("quick");
  const [caseFile, setCaseFile] = useState<CaseFile>(CASES[0]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [revealIndex, setRevealIndex] = useState(0);
  const [speakerIndex, setSpeakerIndex] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [seconds, setSeconds] = useState(30);
  const [votes, setVotes] = useState<Record<string, string>>({});
  const [voterIndex, setVoterIndex] = useState(0);
  const [detectivePicks, setDetectivePicks] = useState<string[]>([]);
  const [lastArrests, setLastArrests] = useState<Assignment[]>([]);
  const [round, setRound] = useState(1);
  const [winner, setWinner] = useState<"innocents" | "culprits">("innocents");
  const [punishment, setPunishment] = useState(PUNISHMENTS[0]);

  useEffect(() => {
    setMode(players.length >= 6 ? "hunt" : "quick");
  }, [players.length]);

  useEffect(() => {
    if (phase !== "questions" || seconds <= 0) return;
    const id = window.setInterval(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearInterval(id);
  }, [phase, seconds]);

  const currentReveal = assignments[revealIndex];
  const speakers = useMemo(
    () => assignments.filter((assignment) => assignment.active && assignment.role !== "Detective"),
    [assignments],
  );
  const currentSpeaker = speakers[speakerIndex];
  const detective = assignments.find((assignment) => assignment.role === "Detective");
  const livingSuspects = assignments.filter(
    (assignment) => assignment.active && assignment.role !== "Detective",
  );
  const accused = useMemo(() => {
    const totals: Record<string, number> = {};
    Object.values(votes).forEach((name) => (totals[name] = (totals[name] || 0) + 1));
    return Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  }, [votes]);

  function addPlayer() {
    const name = draftName.trim();
    if (!name || players.includes(name) || players.length >= 12) return;
    setPlayers([...players, name]);
    setDraftName("");
  }

  function buildAssignments(selectedCase: CaseFile, selectedMode: Mode) {
    const order = shuffled(players);
    const detectiveName = selectedMode === "hunt" ? order[0] : "";
    const culpritCount = selectedMode === "quick" ? 1 : players.length >= 9 ? 3 : 2;
    const culpritNames = new Set(order.slice(selectedMode === "hunt" ? 1 : 0, (selectedMode === "hunt" ? 1 : 0) + culpritCount));
    const innocents = order.filter((name) => name !== detectiveName && !culpritNames.has(name));
    const shuffledLocations = shuffled(selectedCase.locations);
    const shuffledActivities = shuffled(selectedCase.activities);
    const shuffledDetails = shuffled(selectedCase.details);
    const alibiGroup = (index: number) =>
      innocents.length % 2 === 1 && index === innocents.length - 1
        ? Math.max(0, Math.floor((index - 1) / 2))
        : Math.floor(index / 2);

    return players.map((name) => {
      if (name === detectiveName) {
        return {
          name,
          role: "Detective" as Role,
          alibi: "You lead the investigation. You do not need an alibi and cannot be arrested.",
          anchor: `Each round, arrest exactly two suspects. Two innocents at once means immediate defeat.`,
          complication: "Listen for pairs who disagree about a shared detail.",
          active: true,
        };
      }

      if (culpritNames.has(name)) {
        const target = shuffled(innocents)[0] || "another player";
        return {
          name,
          role: "Culprit" as Role,
          alibi: `You committed the crime. Claim you were in ${shuffledLocations[0]} with ${target}.`,
          anchor: `Your invented activity is “${shuffledActivities[0]}.” Convince ${target} to leave room for doubt.`,
          complication: shuffled(COMPLICATIONS)[0],
          active: true,
        };
      }

      const innocentIndex = innocents.indexOf(name);
      const pairIndex = alibiGroup(innocentIndex);
      const partner =
        innocents.find(
          (player, index) => player !== name && alibiGroup(index) === pairIndex,
        ) || "someone nearby";
      const location = shuffledLocations[pairIndex % shuffledLocations.length];
      const activity = shuffledActivities[pairIndex % shuffledActivities.length];
      const detail = shuffledDetails[pairIndex % shuffledDetails.length];
      return {
        name,
        role: "Innocent" as Role,
        alibi: `You were in ${location}, ${activity}. ${partner} was close enough to support your story.`,
        anchor: `Shared memory: ${detail}. This fact is true—do not change it.`,
        complication: shuffled(COMPLICATIONS)[0],
        active: true,
      };
    });
  }

  function startGame(forcedMode = mode) {
    const selectedCase = CASES[Math.floor(Math.random() * CASES.length)];
    setCaseFile(selectedCase);
    setAssignments(buildAssignments(selectedCase, forcedMode));
    setMode(forcedMode);
    setRevealIndex(0);
    setSpeakerIndex(0);
    setQuestionIndex(0);
    setVotes({});
    setDetectivePicks([]);
    setLastArrests([]);
    setRound(1);
    setSeconds(30);
    setPhase("case");
  }

  function nextSecret() {
    if (revealIndex + 1 < assignments.length) {
      setRevealIndex(revealIndex + 1);
      setPhase("handoff");
    } else {
      setSpeakerIndex(0);
      setQuestionIndex(0);
      setSeconds(30);
      setPhase("questions");
    }
  }

  function nextQuestion() {
    if (speakerIndex + 1 < speakers.length) {
      setSpeakerIndex(speakerIndex + 1);
    } else if (questionIndex + 1 < QUESTIONS.length) {
      setSpeakerIndex(0);
      setQuestionIndex(questionIndex + 1);
    } else {
      setPhase("discussion");
      return;
    }
    setSeconds(30);
  }

  function castVote(name: string) {
    const nextVotes = { ...votes, [players[voterIndex]]: name };
    setVotes(nextVotes);
    if (voterIndex + 1 < players.length) {
      setVoterIndex(voterIndex + 1);
    } else {
      const totals: Record<string, number> = {};
      Object.values(nextVotes).forEach((vote) => (totals[vote] = (totals[vote] || 0) + 1));
      const finalAccused = Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0];
      const target = assignments.find((assignment) => assignment.name === finalAccused);
      setWinner(target?.role === "Culprit" ? "innocents" : "culprits");
      setPunishment(shuffled(PUNISHMENTS)[0]);
      setPhase("result");
    }
  }

  function toggleDetectivePick(name: string) {
    setDetectivePicks((current) =>
      current.includes(name)
        ? current.filter((pick) => pick !== name)
        : current.length < 2
          ? [...current, name]
          : current,
    );
  }

  function resolveArrests() {
    const arrests = assignments.filter((assignment) => detectivePicks.includes(assignment.name));
    const caughtCulprits = arrests.filter((assignment) => assignment.role === "Culprit");
    setLastArrests(arrests);
    setAssignments((current) =>
      current.map((assignment) =>
        detectivePicks.includes(assignment.name) ? { ...assignment, active: false } : assignment,
      ),
    );
    setDetectivePicks([]);
    setPunishment(shuffled(PUNISHMENTS)[0]);

    if (caughtCulprits.length === 0) {
      setWinner("culprits");
      setPhase("result");
      return;
    }

    const remainingCulprits = assignments.filter(
      (assignment) =>
        assignment.active &&
        assignment.role === "Culprit" &&
        !detectivePicks.includes(assignment.name),
    );
    if (remainingCulprits.length === 0) {
      setWinner("innocents");
      setPhase("result");
    } else {
      setPhase("roundResult");
    }
  }

  function continueHunt() {
    setRound((value) => value + 1);
    setSpeakerIndex(0);
    setQuestionIndex(Math.min(round, QUESTIONS.length - 1));
    setSeconds(25);
    setPhase("questions");
  }

  function reset() {
    setPhase("setup");
    setVotes({});
    setVoterIndex(0);
  }

  if (experience === "online") return <OnlineMode onBack={() => setExperience("choose")} />;

  if (experience === "choose") {
    return (
      <main>
        <header><div><span className="eyebrow">PASS-THE-PHONE PARTY MYSTERY</span><h1>The Alibi</h1></div></header>
        <section className="machine">
          <img className="game-poster" src={`${import.meta.env.BASE_URL}og.png`} alt="The Alibi — Whose story breaks first?" />
          <p className="step">CHOOSE A MODE</p>
          <div className="entry-grid">
            <button onClick={() => setExperience("local")}><small>SAME ROOM</small><strong>Local Party</strong><span>Pass one phone and talk face to face.</span></button>
            <button onClick={() => setExperience("online")}><small>ANYWHERE</small><strong>Online Match</strong><span>Matchmake, chat, investigate, and vote.</span></button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main>
      <header>
        <div>
          <span className="eyebrow">PASS-THE-PHONE PARTY MYSTERY</span>
          <h1>The Alibi</h1>
        </div>
        <button onClick={() => setExperience("choose")}>Modes</button>
      </header>

      <section className="machine">
        {phase === "setup" && (
          <>
            <p className="step">01 — Player setup</p>
            <img className="game-poster" src={`${import.meta.env.BASE_URL}og.png`} alt="The Alibi — Whose story breaks first?" />
            <h2>Who is playing?</h2>
            <p>Add 3–12 players. The game automatically recommends a mode for your group size.</p>
            <div className="mode-switch" aria-label="Game mode">
              <button className={mode === "quick" ? "selected" : ""} onClick={() => setMode("quick")}>
                <small>3–5 PLAYERS</small><strong>Quick Case</strong><span>One culprit. Everyone votes.</span>
              </button>
              <button className={mode === "hunt" ? "selected" : ""} onClick={() => setMode("hunt")} disabled={players.length < 6}>
                <small>6–12 PLAYERS</small><strong>Detective Hunt</strong><span>Multiple culprits. Two arrests per round.</span>
              </button>
            </div>
            <div className="player-list">
              {players.map((name) => (
                <div className="player" key={name}>
                  <span>{name}</span>
                  <button
                    className="text-button"
                    onClick={() => setPlayers(players.filter((player) => player !== name))}
                    disabled={players.length <= 3}
                    aria-label={`Remove ${name}`}
                  >
                    remove
                  </button>
                </div>
              ))}
            </div>
            <div className="add-row">
              <input
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && addPlayer()}
                placeholder="Player name"
                maxLength={18}
                aria-label="Player name"
              />
              <button onClick={addPlayer}>Add</button>
            </div>
            <button className="primary" onClick={() => startGame(mode)}>Generate case</button>
          </>
        )}

        {phase === "case" && (
          <>
            <p className="step">02 — The case</p>
            <h2>{caseFile.crime}</h2>
            <div className="data-grid">
              <div><small>TIME</small><strong>{caseFile.time}</strong></div>
              <div><small>MODE</small><strong>{mode === "quick" ? "Quick" : "Hunt"}</strong></div>
            </div>
            <p>
              {mode === "quick"
                ? "One culprit is hiding among linked innocent alibis. After questioning, everyone votes."
                : "One detective must remove every culprit. Each round they arrest two people. If both are innocent, the innocent team loses immediately."}
            </p>
            <button className="primary" onClick={() => setPhase("handoff")}>Begin secret roles</button>
          </>
        )}

        {phase === "handoff" && currentReveal && (
          <div className="center">
            <p className="step">PRIVATE SCREEN</p>
            <h2>Hand the device to {currentReveal.name}</h2>
            <p>Everyone else: look away.</p>
            <button className="primary" onClick={() => setPhase("secret")}>I am {currentReveal.name}</button>
          </div>
        )}

        {phase === "secret" && currentReveal && (
          <>
            <p className="step">SECRET ROLE · {currentReveal.name}</p>
            <div className={`role ${currentReveal.role === "Culprit" ? "danger" : currentReveal.role === "Detective" ? "detective" : ""}`}>
              <small>YOU ARE</small>
              <h2>{currentReveal.role}</h2>
            </div>
            <p className="fact">{currentReveal.alibi}</p>
            <div className="note">
              <small>{currentReveal.role === "Detective" ? "RULE" : "ALIBI ANCHOR"}</small>
              <strong>{currentReveal.anchor}</strong>
            </div>
            <div className="note subtle">
              <small>PRIVATE COMPLICATION</small>
              <strong>{currentReveal.complication}</strong>
            </div>
            <button className="primary" onClick={nextSecret}>Hide my role</button>
          </>
        )}

        {phase === "questions" && currentSpeaker && (
          <>
            <p className="step">ROUND {round} · INTERROGATION {questionIndex + 1}/{QUESTIONS.length}</p>
            <h2>{currentSpeaker.name}, answer:</h2>
            <blockquote>{QUESTIONS[questionIndex]}</blockquote>
            <div className={`timer ${seconds <= 10 ? "urgent" : ""}`}>{seconds}</div>
            <p>Say it out loud. Your answer is not recorded.</p>
            <button className="primary" onClick={nextQuestion}>
              {seconds === 0 ? "Time is up — next" : "Answer given — next"}
            </button>
          </>
        )}

        {phase === "discussion" && (
          <>
            <p className="step">03 — Round {round} discussion</p>
            <h2>Break an alibi.</h2>
            <div className="clues">
              {caseFile.clues.slice(0, Math.min(round + 1, caseFile.clues.length)).map((clue) => <p key={clue}>CLUE: {clue}</p>)}
            </div>
            <p>Compare linked locations, activities, witnesses, and shared memories. A truthful pair should agree on their anchor.</p>
            <button
              className="primary"
              onClick={() => {
                if (mode === "quick") {
                  setVoterIndex(0);
                  setPhase("vote");
                } else {
                  setPhase("detectivePick");
                }
              }}
            >
              {mode === "quick" ? "Start private voting" : `Give the device to ${detective?.name}`}
            </button>
          </>
        )}

        {phase === "vote" && (
          <>
            <p className="step">PRIVATE VOTE {voterIndex + 1}/{players.length}</p>
            <h2>{players[voterIndex]}, who did it?</h2>
            <p>Tap one suspect, then pass the device.</p>
            <div className="vote-grid">
              {players.filter((name) => name !== players[voterIndex]).map((name) => (
                <button key={name} onClick={() => castVote(name)}>{name}</button>
              ))}
            </div>
          </>
        )}

        {phase === "detectivePick" && (
          <>
            <p className="step">DETECTIVE DECISION · ROUND {round}</p>
            <h2>{detective?.name}, arrest two.</h2>
            <p>Catch at least one culprit to continue. If both are innocent, your team loses immediately.</p>
            <div className="vote-grid">
              {livingSuspects.map((suspect) => (
                <button
                  className={detectivePicks.includes(suspect.name) ? "picked" : ""}
                  key={suspect.name}
                  onClick={() => toggleDetectivePick(suspect.name)}
                >
                  {detectivePicks.includes(suspect.name) ? "✓ " : ""}{suspect.name}
                </button>
              ))}
            </div>
            <button className="primary" disabled={detectivePicks.length !== 2} onClick={resolveArrests}>
              Confirm two arrests
            </button>
          </>
        )}

        {phase === "roundResult" && (
          <>
            <p className="step">ROUND {round} RESULT</p>
            <h2>The hunt continues.</h2>
            <div className="arrest-list">
              {lastArrests.map((arrest) => (
                <div key={arrest.name}><strong>{arrest.name}</strong><span>{arrest.role}</span></div>
              ))}
            </div>
            <p>A culprit was caught, but at least one remains. Arrested players stay silent and help watch for contradictions.</p>
            <button className="primary" onClick={continueHunt}>Reveal another clue</button>
          </>
        )}

        {phase === "result" && (
          <>
            <p className="step">04 — Case closed</p>
            <h2>{winner === "innocents" ? "The innocent team wins." : "The culprits win."}</h2>
            <div className="reveal">
              <small>THE CULPRIT{assignments.filter((a) => a.role === "Culprit").length > 1 ? "S WERE" : " WAS"}</small>
              <strong>{assignments.filter((a) => a.role === "Culprit").map((a) => a.name).join(" · ")}</strong>
              {mode === "quick" && <span>The group accused {accused || "nobody"}.</span>}
            </div>
            <div className="note">
              <small>PUNISHMENT</small>
              <strong>{punishment}</strong>
            </div>
            <button className="primary" onClick={() => startGame(mode)}>Same players, new case</button>
            <button className="secondary" onClick={reset}>Change players or mode</button>
          </>
        )}
      </section>

      <footer>
        <span>WHOSE STORY BREAKS FIRST?</span>
        <span>v0.2</span>
      </footer>
    </main>
  );
}
