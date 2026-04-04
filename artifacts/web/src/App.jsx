import { useState, useRef } from "react";

const PHRASES = {
  "About Me": [
    "I can hear you, but I can't speak.",
    "Please be patient, I'm typing my reply.",
    "This is my voice — I designed it myself.",
    "I understand everything you're saying.",
    "I use this app to speak for me.",
  ],
  Greetings: ["Hello!", "Good morning", "Nice to meet you", "How are you?", "Goodbye"],
  Needs: ["One moment please", "Can you repeat that?", "I need help", "Please slow down", "Thank you"],
  Responses: ["Yes", "No", "Maybe", "I agree", "I'm not sure"],
  Urgent: ["I need immediate help", "Call 911", "I'm in pain", "Please call someone"],
};

const STEPS = ["gender", "age", "accent", "personality", "preview"];

const OPTIONS = {
  gender: {
    label: "How would you describe your voice?",
    sub: "This shapes the foundation of your voice",
    choices: ["Masculine", "Feminine", "Neutral / Androgynous"],
  },
  age: {
    label: "What's your age range?",
    sub: "Voices naturally carry age — let's match yours",
    choices: ["Teen (13–17)", "Young Adult (18–30)", "Adult (31–50)", "Older Adult (51+)"],
  },
  accent: {
    label: "What accent feels like home?",
    sub: "Your voice should sound like you, not a stranger",
    choices: ["American English", "British English", "Australian English", "Irish", "South African", "Neutral"],
  },
  personality: {
    label: "One word that's you?",
    sub: "This gives your voice its character",
    choices: ["Warm & Gentle", "Calm & Measured", "Confident & Clear", "Cheerful & Bright", "Soft & Quiet"],
  },
};

const API_KEY = import.meta.env.VITE_ELEVENLABS_API_KEY;

async function generateVoicePreviews(answers) {
  const prompt = `A ${answers.gender} voice, ${answers.age} age range, ${answers.accent} accent, ${answers.personality} quality. Natural, human, expressive.`;
  const response = await fetch("https://api.elevenlabs.io/v1/text-to-voice/design", {
    method: "POST",
    headers: {
      "xi-api-key": API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      voice_description: prompt,
      auto_generate_text: true,
    }),
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(err);
  }
  const data = await response.json();
  return data.previews;
}

async function speakText(text, voiceId) {
  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": API_KEY,
        "Content-Type": "application/json",
        "accept": "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    }
  );
  if (!response.ok) {
    const err = await response.text();
    throw new Error(err);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  return url;
}

export default function MyVoice() {
  const [screen, setScreen] = useState("splash");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [activeTab, setActiveTab] = useState("About Me");
  const [inputText, setInputText] = useState("");
  const [history, setHistory] = useState([]);
  const [speaking, setSpeaking] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [previews, setPreviews] = useState([]);
  const [previewPlaying, setPreviewPlaying] = useState(null);
  const [selectedPreview, setSelectedPreview] = useState(null);
  const [error, setError] = useState(null);

  const currentAudio = useRef(null);
  const currentStepKey = STEPS[step];

  const resetApp = () => {
    localStorage.removeItem("myvoice_id");
    localStorage.removeItem("myvoice_generated_id");
    if (currentAudio.current) {
      currentAudio.current.pause();
      currentAudio.current = null;
    }
    setScreen("splash");
    setStep(0);
    setAnswers({});
    setPreviews([]);
    setSelectedPreview(null);
    setError(null);
    setGenerating(false);
    setPreviewPlaying(null);
  };

  const playPreview = (voiceId, base64) => {
    if (currentAudio.current) {
      currentAudio.current.pause();
      currentAudio.current = null;
    }
    if (previewPlaying === voiceId) {
      setPreviewPlaying(null);
      return;
    }
    const audio = new Audio("data:audio/mpeg;base64," + base64);
    currentAudio.current = audio;
    setPreviewPlaying(voiceId);
    audio.play();
    audio.onended = () => {
      setPreviewPlaying(null);
      currentAudio.current = null;
    };
  };

  const handleChoice = async (choice) => {
    const newAnswers = { ...answers, [currentStepKey]: choice };
    setAnswers(newAnswers);
    if (step < STEPS.length - 2) {
      setStep(step + 1);
    } else {
      setGenerating(true);
      setError(null);
      try {
        const voicePreviews = await generateVoicePreviews(newAnswers);
        setPreviews(voicePreviews);
        setStep(STEPS.length - 1);
      } catch (e) {
        setError("Couldn't generate voices: " + e.message);
      } finally {
        setGenerating(false);
      }
    }
  };

  const handleSelectVoice = () => {
    if (!selectedPreview) return;
    if (currentAudio.current) {
      currentAudio.current.pause();
      currentAudio.current = null;
    }
    setPreviewPlaying(null);
    localStorage.setItem("myvoice_generated_id", selectedPreview);
    localStorage.removeItem("myvoice_id");
    setScreen("main");
  };

  const handleSpeak = async (text) => {
    if (!text.trim() || speaking) return;

    let voiceId = localStorage.getItem("myvoice_id");

    if (!voiceId) {
      const generatedId = localStorage.getItem("myvoice_generated_id");
      if (!generatedId) { setError("No voice found. Please start over."); return; }
      setSpeaking(true);
      try {
        const res = await fetch("https://api.elevenlabs.io/v1/text-to-voice", {
          method: "POST",
          headers: { "xi-api-key": API_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({
            voice_name: "MyVoice",
            voice_description: "A personal AAC voice designed by the user",
            generated_voice_id: generatedId,
          }),
        });
        if (!res.ok) { const err = await res.text(); throw new Error(err); }
        const data = await res.json();
        voiceId = data.voice_id;
        localStorage.setItem("myvoice_id", voiceId);
      } catch (e) {
        setError("Couldn't save voice: " + e.message);
        setSpeaking(false);
        return;
      }
    }

    setError(null);
    setHistory((h) => [text, ...h.slice(0, 9)]);
    try {
      const url = await speakText(text, voiceId);
      if (currentAudio.current) { currentAudio.current.pause(); currentAudio.current = null; }
      const audio = new Audio(url);
      currentAudio.current = audio;
      setSpeaking(true);
      await audio.play();
      audio.onended = () => { currentAudio.current = null; setSpeaking(false); };
    } catch (e) {
      setError("Couldn't play audio: " + e.message);
      setSpeaking(false);
    }
  };

  // SPLASH
  if (screen === "splash") {
    return (
      <div style={styles.splash}>
        <div style={styles.splashInner}>
          <div style={styles.waveform}>
            {[4, 8, 13, 9, 14, 6, 11, 7, 12, 5, 10, 8, 13].map((h, i) => (
              <div key={i} style={{ ...styles.waveBar, height: h * 4, animationDelay: `${i * 0.08}s` }} />
            ))}
          </div>
          <h1 style={styles.splashTitle}>MyVoice</h1>
          <p style={styles.splashSub}>Your words. Your voice. Finally.</p>
          <button style={styles.splashBtn} onClick={() => setScreen("onboarding")}>
            Get started →
          </button>
          <p style={styles.splashNote}>Designed for people who can't speak but have a lot to say</p>
        </div>
      </div>
    );
  }

  // GENERATING
  if (screen === "onboarding" && generating) {
    return (
      <div style={styles.centered}>
        <div style={styles.genSpinner}>
          {[0,1,2,3,4,5,6,7].map(i => (
            <div key={i} style={{ ...styles.genDot, transform: `rotate(${i*45}deg) translateY(-28px)`, animationDelay: `${i*0.1}s` }} />
          ))}
        </div>
        <h2 style={styles.genTitle}>Crafting your voice…</h2>
        <p style={styles.genSub}>Building something that sounds like you</p>
      </div>
    );
  }

  // PREVIEW
  if (screen === "onboarding" && currentStepKey === "preview") {
    return (
      <div style={styles.onboard}>
        <div style={styles.onboardCard}>
          <div style={styles.progressRow}>
            {STEPS.slice(0, -1).map((_, i) => (
              <div key={i} style={{ ...styles.progressDot, background: "#c4b5fd" }} />
            ))}
          </div>
          <h2 style={styles.stepLabel}>This could be your voice</h2>
          <p style={styles.stepSub}>Three voices made just for you. Press ▶ to hear each one.</p>
          {error && (
            <div style={{ textAlign: "center", marginBottom: 16 }}>
              <p style={styles.errorText}>{error}</p>
              <button style={styles.backBtn} onClick={resetApp}>← Start over</button>
            </div>
          )}
          <div style={styles.previewList}>
            {previews.map((p, i) => (
              <div
                key={p.generated_voice_id}
                style={{
                  ...styles.previewCard,
                  border: selectedPreview === p.generated_voice_id
                    ? "2px solid #c4b5fd"
                    : "2px solid rgba(255,255,255,0.1)"
                }}
                onClick={() => setSelectedPreview(p.generated_voice_id)}
              >
                <div style={styles.previewLeft}>
                  <button
                    style={{
                      ...styles.playBtn,
                      background: previewPlaying === p.generated_voice_id ? "#ffffff" : "#c4b5fd",
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      playPreview(p.generated_voice_id, p.audio_base_64);
                    }}
                  >
                    {previewPlaying === p.generated_voice_id ? "■" : "▶"}
                  </button>
                  <div>
                    <div style={styles.previewName}>Voice {i + 1}</div>
                    <div style={styles.previewDesc}>
                      {previewPlaying === p.generated_voice_id ? "Playing… tap to stop" : "Tap to hear"}
                    </div>
                  </div>
                </div>
                {selectedPreview === p.generated_voice_id && <div style={styles.checkmark}>✓</div>}
              </div>
            ))}
          </div>
          <button
            style={{ ...styles.nextBtn, opacity: selectedPreview ? 1 : 0.4 }}
            onClick={handleSelectVoice}
            disabled={!selectedPreview}
          >
            This is my voice →
          </button>
          <button style={styles.backBtn} onClick={resetApp}>← Start over</button>
        </div>
      </div>
    );
  }

  // QUESTIONS
  if (screen === "onboarding") {
    const opt = OPTIONS[currentStepKey];
    return (
      <div style={styles.onboard}>
        <div style={styles.onboardCard}>
          <div style={styles.progressRow}>
            {STEPS.slice(0, -1).map((_, i) => (
              <div key={i} style={{ ...styles.progressDot, background: i <= step ? "#c4b5fd" : "rgba(255,255,255,0.15)" }} />
            ))}
          </div>
          <div style={styles.stepNum}>Step {step + 1} of {STEPS.length - 1}</div>
          <h2 style={styles.stepLabel}>{opt.label}</h2>
          <p style={styles.stepSub}>{opt.sub}</p>
          <div style={styles.choices}>
            {opt.choices.map((c) => (
              <button key={c} style={styles.choiceBtn} onClick={() => handleChoice(c)}>{c}</button>
            ))}
          </div>
          {step > 0 && (
            <button style={styles.backBtn} onClick={() => setStep(step - 1)}>← Back</button>
          )}
        </div>
      </div>
    );
  }

  // MAIN SCREEN
  return (
    <div style={styles.main}>
      <div style={styles.header}>
        <div style={styles.headerLeft}>
          <div style={styles.headerLogo}>M</div>
          <div>
            <div style={styles.headerName}>MyVoice</div>
            <div style={styles.headerVoice}>Your personal voice is ready</div>
          </div>
        </div>
        <button style={styles.urgentBtn} onClick={() => handleSpeak("I need immediate help")}>🆘</button>
      </div>

      {error && (
        <div style={{ textAlign: "center", padding: "8px 20px" }}>
          <p style={styles.errorText}>{error}</p>
          <button style={styles.backBtn} onClick={resetApp}>← Start over</button>
        </div>
      )}

      <div style={styles.typeArea}>
        <textarea
          style={styles.textarea}
          placeholder="Type what you want to say…"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSpeak(inputText);
              setInputText("");
            }
          }}
          rows={3}
        />
        <button
          style={{ ...styles.speakBtn, opacity: speaking ? 0.7 : 1 }}
          onClick={() => { handleSpeak(inputText); setInputText(""); }}
        >
          {speaking ? (
            <div style={styles.speakingWave}>
              {[1,2,3,4,5].map(i => (
                <div key={i} style={{ ...styles.speakBar, animationDelay: `${i*0.1}s` }} />
              ))}
            </div>
          ) : (
            <span style={styles.speakIcon}>▶ Speak</span>
          )}
        </button>
      </div>

      {history.length > 0 && (
        <div style={styles.recentRow}>
          <div style={styles.recentLabel}>Recent</div>
          <div style={styles.recentScroll}>
            {history.slice(0, 4).map((h, i) => (
              <button key={i} style={styles.recentChip} onClick={() => handleSpeak(h)}>
                {h.length > 22 ? h.slice(0, 22) + "…" : h}
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={styles.phraseSection}>
        <div style={styles.tabs}>
          {Object.keys(PHRASES).map((tab) => (
            <button
              key={tab}
              style={{ ...styles.tab, ...(activeTab === tab ? styles.tabActive : {}) }}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
        <div style={styles.phrases}>
          {PHRASES[activeTab].map((phrase) => (
            <button key={phrase} style={styles.phraseBtn} onClick={() => handleSpeak(phrase)}>
              {phrase}
            </button>
          ))}
        </div>
      </div>

      <div style={styles.footer}>
        <button style={styles.resetBtn} onClick={resetApp}>Change my voice</button>
      </div>
    </div>
  );
}

const serif = "'DM Serif Display', Georgia, serif";
const sans = "'DM Sans', system-ui, -apple-system, sans-serif";

const styles = {
  splash: { minHeight: "100vh", background: "#0e0e0f", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: sans },
  splashInner: { textAlign: "center", padding: "40px 24px", maxWidth: 380 },
  waveform: { display: "flex", alignItems: "center", gap: 4, height: 60, justifyContent: "center", marginBottom: 32 },
  waveBar: { width: 4, borderRadius: 2, background: "#c4b5fd", animation: "pulse 1.4s ease-in-out infinite alternate" },
  splashTitle: { fontSize: 52, fontWeight: "400", color: "#f5f5f0", margin: "0 0 12px", letterSpacing: "-0.5px", fontFamily: serif },
  splashSub: { fontSize: 16, color: "rgba(245,245,240,0.5)", margin: "0 0 48px", fontFamily: sans },
  splashBtn: { background: "#c4b5fd", color: "#0e0e0f", border: "none", borderRadius: 100, padding: "16px 40px", fontSize: 16, fontWeight: "600", cursor: "pointer", display: "block", width: "100%", marginBottom: 20, fontFamily: sans },
  splashNote: { fontSize: 13, color: "rgba(245,245,240,0.3)", lineHeight: 1.5, fontFamily: sans },
  centered: { minHeight: "100vh", background: "#0e0e0f", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontFamily: sans },
  genSpinner: { position: "relative", width: 80, height: 80, margin: "0 auto 32px" },
  genDot: { position: "absolute", top: "50%", left: "50%", width: 8, height: 8, borderRadius: "50%", background: "#c4b5fd", marginLeft: -4, marginTop: -4, animation: "pulse 1s ease-in-out infinite alternate" },
  genTitle: { fontSize: 26, fontWeight: "400", color: "#f5f5f0", margin: "0 0 8px", fontFamily: serif },
  genSub: { fontSize: 14, color: "rgba(245,245,240,0.4)", fontFamily: sans },
  onboard: { minHeight: "100vh", background: "#0e0e0f", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: sans },
  onboardCard: { width: "100%", maxWidth: 420 },
  progressRow: { display: "flex", gap: 8, marginBottom: 32 },
  progressDot: { width: 8, height: 8, borderRadius: "50%", transition: "background 0.3s" },
  stepNum: { fontSize: 12, color: "rgba(245,245,240,0.35)", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 12, fontFamily: sans },
  stepLabel: { fontSize: 30, fontWeight: "400", color: "#f5f5f0", margin: "0 0 8px", lineHeight: 1.2, fontFamily: serif },
  stepSub: { fontSize: 14, color: "rgba(245,245,240,0.4)", margin: "0 0 32px", fontFamily: sans },
  choices: { display: "flex", flexDirection: "column", gap: 12 },
  choiceBtn: { background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, padding: "16px 20px", color: "#f5f5f0", fontSize: 15, cursor: "pointer", textAlign: "left", fontFamily: sans },
  backBtn: { background: "none", border: "none", color: "rgba(245,245,240,0.35)", fontSize: 14, cursor: "pointer", marginTop: 16, fontFamily: sans, padding: 0, display: "block" },
  previewList: { display: "flex", flexDirection: "column", gap: 12, marginBottom: 24 },
  previewCard: { borderRadius: 12, padding: "16px 20px", background: "rgba(255,255,255,0.04)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between", transition: "border-color 0.2s" },
  previewLeft: { display: "flex", alignItems: "center", gap: 16 },
  playBtn: { width: 40, height: 40, borderRadius: "50%", border: "none", cursor: "pointer", fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "background 0.2s" },
  previewName: { color: "#f5f5f0", fontSize: 15, fontWeight: "500", marginBottom: 2, fontFamily: sans },
  previewDesc: { color: "rgba(245,245,240,0.4)", fontSize: 13, fontFamily: sans },
  checkmark: { color: "#c4b5fd", fontSize: 18, fontWeight: "bold" },
  nextBtn: { background: "#c4b5fd", color: "#0e0e0f", border: "none", borderRadius: 100, padding: "16px 40px", fontSize: 16, fontWeight: "600", cursor: "pointer", width: "100%", fontFamily: sans, transition: "opacity 0.2s" },
  errorText: { color: "#ff6b6b", fontSize: 13, margin: "0 0 8px", fontFamily: sans },
  main: { minHeight: "100vh", background: "#0e0e0f", display: "flex", flexDirection: "column", fontFamily: sans, maxWidth: 480, margin: "0 auto", paddingBottom: 40 },
  header: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 20px 16px", borderBottom: "1px solid rgba(255,255,255,0.07)" },
  headerLeft: { display: "flex", alignItems: "center", gap: 12 },
  headerLogo: { width: 36, height: 36, borderRadius: 10, background: "#c4b5fd", color: "#0e0e0f", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "600", fontSize: 16, fontFamily: sans },
  headerName: { color: "#f5f5f0", fontSize: 15, fontWeight: "600", fontFamily: serif },
  headerVoice: { color: "rgba(245,245,240,0.35)", fontSize: 12, fontFamily: sans },
  urgentBtn: { background: "#2a0a0a", border: "1px solid #5a1a1a", borderRadius: 10, width: 44, height: 44, fontSize: 20, cursor: "pointer" },
  typeArea: { padding: "20px 20px 0", display: "flex", flexDirection: "column", gap: 12 },
  textarea: { background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: "16px", color: "#f5f5f0", fontSize: 17, fontFamily: sans, resize: "none", outline: "none", lineHeight: 1.5 },
  speakBtn: { background: "#c4b5fd", border: "none", borderRadius: 14, padding: "18px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", minHeight: 56, transition: "opacity 0.2s" },
  speakIcon: { color: "#0e0e0f", fontSize: 16, fontWeight: "600", fontFamily: sans },
  speakingWave: { display: "flex", alignItems: "center", gap: 4, height: 24 },
  speakBar: { width: 4, height: "100%", background: "#0e0e0f", borderRadius: 2, animation: "pulse 0.6s ease-in-out infinite alternate" },
  recentRow: { padding: "16px 20px 0" },
  recentLabel: { color: "rgba(245,245,240,0.3)", fontSize: 11, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 10, fontFamily: sans },
  recentScroll: { display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 },
  recentChip: { background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 100, padding: "8px 14px", color: "rgba(245,245,240,0.6)", fontSize: 13, cursor: "pointer", whiteSpace: "nowrap", fontFamily: sans, flexShrink: 0 },
  phraseSection: { padding: "20px 20px 0", flex: 1 },
  tabs: { display: "flex", gap: 8, marginBottom: 16, overflowX: "auto" },
  tab: { background: "none", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 100, padding: "8px 16px", color: "rgba(245,245,240,0.4)", fontSize: 13, cursor: "pointer", whiteSpace: "nowrap", fontFamily: sans },
  tabActive: { background: "rgba(196,181,253,0.1)", borderColor: "#c4b5fd", color: "#c4b5fd" },
  phrases: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 },
  phraseBtn: { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12, padding: "14px 12px", color: "#f5f5f0", fontSize: 14, cursor: "pointer", textAlign: "left", fontFamily: sans, lineHeight: 1.4 },
  footer: { padding: "24px 20px 0", display: "flex", justifyContent: "center" },
  resetBtn: { background: "none", border: "none", color: "rgba(245,245,240,0.2)", fontSize: 13, cursor: "pointer", fontFamily: sans },
};

const styleEl = document.createElement("style");
styleEl.innerHTML = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@400;500;600&display=swap');
  @keyframes pulse { from { transform: scaleY(0.4); opacity: 0.6; } to { transform: scaleY(1); opacity: 1; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: #0e0e0f; }
  textarea::placeholder { color: rgba(245,245,240,0.25); }
  textarea:focus { border-color: rgba(196,181,253,0.4) !important; }
  button:hover { filter: brightness(1.1); }
  ::-webkit-scrollbar { display: none; }
`;
document.head.appendChild(styleEl);
