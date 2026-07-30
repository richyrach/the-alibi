"use client";

import { useEffect, useMemo, useState } from "react";

type Phase =
  | "setup"
  | "case"
  | "handoff"
  | "secret"
  | "questions"
  | "discussion"
  | "vote"
  | "result";

type Assignment = {
  name: string;
  role: "Culprit" | "Innocent";
  fact: string;
  complication: string;
};

type CaseFile = {
  crime: string;
  time: string;
  locations: string[];
  clues: string[];
};

const CASES: CaseFile[] = [
  {
    crime: "Someone stole the principal's pet snake.",
    time: "9:00 PM",
    locations: ["the kitchen", "the gym", "the hallway", "the library"],
    clues: ["A red thread was found nearby.", "Someone heard a metal door slam."],
  },
  {
    crime: "Someone replaced the birthday cake with a cardboard fake.",
    time: "7:30 PM",
    locations: ["the balcony", "the kitchen", "the garden", "the living room"],
    clues: ["There was blue icing on a doorknob.", "A chair had been moved."],
  },
  {
    crime: "Someone released forty pigeons inside the museum.",
    time: "11:15 PM",
    locations: ["the gift shop", "the east gallery", "the roof", "the café"],
    clues: ["A silver key was left behind.", "A witness smelled popcorn."],
  },
  {
    crime: "Someone deleted the final episode of everyone's favorite show.",
    time: "8:45 PM",
    locations: ["the server room", "the lounge", "the parking lot", "the office"],
    clues: ["A half-finished soda was found.", "The lights flickered twice."],
  },
];

const COMPLICATIONS = [
  "You cannot mention food.",
  "You must protect the player to your left.",
  "Work the word “sandwich” into your story.",
  "Claim that you heard a strange noise.",
  "Act suspicious even if you are innocent.",
  "Mention another player in your alibi.",
];

const QUESTIONS = [
  "Where were you at the time of the incident?",
  "What exactly were you doing?",
  "Who can confirm your story?",
  "What suspicious thing did you notice?",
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
  const [phase, setPhase] = useState<Phase>("setup");
  const [players, setPlayers] = useState(["Alex", "Sam", "Jordan"]);
  const [draftName, setDraftName] = useState("");
  const [caseFile, setCaseFile] = useState<CaseFile>(CASES[0]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [playerIndex, setPlayerIndex] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [seconds, setSeconds] = useState(30);
  const [votes, setVotes] = useState<Record<string, string>>({});
  const [voterIndex, setVoterIndex] = useState(0);
  const [punishment, setPunishment] = useState(PUNISHMENTS[0]);

  const current = assignments[playerIndex];

  useEffect(() => {
    if (phase !== "questions" || seconds <= 0) return;
    const id = window.setInterval(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearInterval(id);
  }, [phase, seconds]);

  const accused = useMemo(() => {
    const totals: Record<string, number> = {};
    Object.values(votes).forEach((name) => (totals[name] = (totals[name] || 0) + 1));
    return Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  }, [votes]);

  const culprit = assignments.find((assignment) => assignment.role === "Culprit");

  function addPlayer() {
    const name = draftName.trim();
    if (!name || players.includes(name) || players.length >= 8) return;
    setPlayers([...players, name]);
    setDraftName("");
  }

  function startGame() {
    const selectedCase = CASES[Math.floor(Math.random() * CASES.length)];
    const culpritIndex = Math.floor(Math.random() * players.length);
    const locations = shuffled(selectedCase.locations);
    setCaseFile(selectedCase);
    setAssignments(
      players.map((name, index) => ({
        name,
        role: index === culpritIndex ? "Culprit" : "Innocent",
        fact:
          index === culpritIndex
            ? "You committed the crime. Invent a believable alibi."
            : `You were near ${locations[index % locations.length]} at ${selectedCase.time}. You did not commit the crime.`,
        complication: shuffled(COMPLICATIONS)[0],
      })),
    );
    setPlayerIndex(0);
    setVotes({});
    setPhase("case");
  }

  function nextSecret() {
    if (playerIndex + 1 < assignments.length) {
      setPlayerIndex(playerIndex + 1);
      setPhase("handoff");
    } else {
      setPlayerIndex(0);
      setQuestionIndex(0);
      setSeconds(30);
      setPhase("questions");
    }
  }

  function nextQuestion() {
    if (playerIndex + 1 < assignments.length) {
      setPlayerIndex(playerIndex + 1);
    } else if (questionIndex + 1 < QUESTIONS.length) {
      setPlayerIndex(0);
      setQuestionIndex(questionIndex + 1);
    } else {
      setPhase("discussion");
      return;
    }
    setSeconds(30);
  }

  function castVote(name: string) {
    setVotes({ ...votes, [players[voterIndex]]: name });
    if (voterIndex + 1 < players.length) {
      setVoterIndex(voterIndex + 1);
    } else {
      setPunishment(shuffled(PUNISHMENTS)[0]);
      setPhase("result");
    }
  }

  function reset() {
    setPhase("setup");
    setVotes({});
    setVoterIndex(0);
  }

  return (
    <main>
      <header>
        <div>
          <span className="eyebrow">BARE PROTOTYPE · NO AI YET</span>
          <h1>The Alibi</h1>
        </div>
        <span className="phase-label">{phase}</span>
      </header>

      <section className="machine">
        {phase === "setup" && (
          <>
            <p className="step">01 — Player setup</p>
            <h2>Who is playing?</h2>
            <p>Add 3–8 players. You will pass this device around.</p>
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
            <button className="primary" onClick={startGame}>
              Generate case
            </button>
          </>
        )}

        {phase === "case" && (
          <>
            <p className="step">02 — The case</p>
            <h2>{caseFile.crime}</h2>
            <div className="data-grid">
              <div><small>TIME</small><strong>{caseFile.time}</strong></div>
              <div><small>PLAYERS</small><strong>{players.length}</strong></div>
            </div>
            <p>One of you did it. Everyone else has an awkward but truthful starting fact.</p>
            <button className="primary" onClick={() => setPhase("handoff")}>
              Begin secret roles
            </button>
          </>
        )}

        {phase === "handoff" && current && (
          <div className="center">
            <p className="step">PRIVATE SCREEN</p>
            <h2>Hand the device to {current.name}</h2>
            <p>Everyone else: look away.</p>
            <button className="primary" onClick={() => setPhase("secret")}>
              I am {current.name}
            </button>
          </div>
        )}

        {phase === "secret" && current && (
          <>
            <p className="step">SECRET ROLE · {current.name}</p>
            <div className={`role ${current.role === "Culprit" ? "danger" : ""}`}>
              <small>YOU ARE</small>
              <h2>{current.role}</h2>
            </div>
            <p className="fact">{current.fact}</p>
            <div className="note">
              <small>PRIVATE COMPLICATION</small>
              <strong>{current.complication}</strong>
            </div>
            <button className="primary" onClick={nextSecret}>Hide my role</button>
          </>
        )}

        {phase === "questions" && current && (
          <>
            <p className="step">INTERROGATION {questionIndex + 1}/{QUESTIONS.length}</p>
            <h2>{current.name}, answer:</h2>
            <blockquote>{QUESTIONS[questionIndex]}</blockquote>
            <div className={`timer ${seconds <= 10 ? "urgent" : ""}`}>{seconds}</div>
            <p>Say your answer out loud. The app does not record anything.</p>
            <button className="primary" onClick={nextQuestion}>
              {seconds === 0 ? "Time is up — next" : "Answer given — next"}
            </button>
          </>
        )}

        {phase === "discussion" && (
          <>
            <p className="step">03 — Open discussion</p>
            <h2>Find the contradiction.</h2>
            <div className="clues">
              {caseFile.clues.map((clue) => <p key={clue}>CLUE: {clue}</p>)}
            </div>
            <p>Discuss everyone’s alibi. Ask follow-up questions. When ready, vote privately.</p>
            <button
              className="primary"
              onClick={() => {
                setVoterIndex(0);
                setPhase("vote");
              }}
            >
              Start voting
            </button>
          </>
        )}

        {phase === "vote" && (
          <>
            <p className="step">PRIVATE VOTE {voterIndex + 1}/{players.length}</p>
            <h2>{players[voterIndex]}, who did it?</h2>
            <p>Tap a suspect, then pass the device.</p>
            <div className="vote-grid">
              {players
                .filter((name) => name !== players[voterIndex])
                .map((name) => (
                  <button key={name} onClick={() => castVote(name)}>{name}</button>
                ))}
            </div>
          </>
        )}

        {phase === "result" && culprit && (
          <>
            <p className="step">04 — Case closed</p>
            <h2>{accused === culprit.name ? "The group solved it." : "The culprit escaped."}</h2>
            <div className="reveal">
              <small>THE CULPRIT WAS</small>
              <strong>{culprit.name}</strong>
              <span>The group accused {accused || "nobody"}.</span>
            </div>
            <div className="note">
              <small>PUNISHMENT</small>
              <strong>{punishment}</strong>
            </div>
            <button className="primary" onClick={startGame}>Same players, new case</button>
            <button className="secondary" onClick={reset}>Change players</button>
          </>
        )}
      </section>

      <footer>
        <span>LOCAL GAME ENGINE</span>
        <span>v0.1</span>
      </footer>
    </main>
  );
}
