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

const TAB_ICONS = {
  "About Me": "👤",
  Greetings: "👋",
  Needs: "🙏",
  Responses: "💬",
  Urgent: "🆘",
};

const TAB_SHORT = {
  "About Me": "Me",
  Greetings: "Hello",
  Needs: "Needs",
  Responses: "Reply",
  Urgent: "Urgent",
};

const STEPS = ["gender", "age", "accent", "personality", "preview"];

const OPTIONS = {
  gender: {
    label: "How would you describe your voice?",
    sub: "This shapes the foundation of your voice",
    choices: [
      { label: "Masculine", icon: "♂️" },
      { label: "Feminine", icon: "♀️" },
      { label: "Neutral / Androgynous", icon: "⚧️" },
    ],
  },
  age: {
    label: "What's your age range?",
    sub: "Voices naturally carry age — let's match yours",
    choices: [
      { label: "Teen (13–17)", icon: "🌱" },
      { label: "Young Adult (18–30)", icon: "✨" },
      { label: "Adult (31–50)", icon: "🌿" },
      { label: "Older Adult (51+)", icon: "🍂" },
    ],
  },
  accent: {
    label: "What accent feels like home?",
    sub: "Your voice should sound like you, not a stranger",
    choices: [
      { label: "American English", icon: "🇺🇸" },
      { label: "British English", icon: "🇬🇧" },
      { label: "Australian English", icon: "🇦🇺" },
      { label: "Canadian English", icon: "🇨🇦" },
      { label: "Neutral", icon: "🌍" },
    ],
  },
  personality: {
    label: "One word that's you?",
    sub: "This gives your voice its character",
    choices: [
      { label: "Warm & Gentle", icon: "🌸" },
      { label: "Calm & Measured", icon: "🌊" },
      { label: "Confident & Clear", icon: "⚡" },
      { label: "Cheerful & Bright", icon: "☀️" },
      { label: "Soft & Quiet", icon: "🌙" },
    ],
  },
};

const API_KEY = import.meta.env.VITE_ELEVENLABS_API_KEY;

async function generateVoicePreviews(answers) {
  const genderMap = {
    "Masculine": "Male",
    "Feminine": "Female",
    "Neutral / Androgynous": "Gender-neutral, androgynous",
  };
  const ageMap = {
    "Teen (13–17)": "15–17",
    "Young Adult (18–30)": "22–28",
    "Adult (31–50)": "35–45",
    "Older Adult (51+)": "55–65",
  };
  const accentMap = {
    "American English": "Native American English",
    "British English": "Native British English, RP accent",
    "Australian English": "Native Australian English",
    "Canadian English": "Native Canadian English",
    "Neutral": "Neutral accent, clear and universally understood",
  };
  const personalityMap = {
    "Warm & Gentle": "warm, gentle, soft-spoken",
    "Calm & Measured": "calm, measured, composed",
    "Confident & Clear": "confident, clear, assertive",
    "Cheerful & Bright": "cheerful, bright, upbeat",
    "Soft & Quiet": "soft, quiet, understated",
  };

  const gender = genderMap[answers.gender] || answers.gender;
  const age = ageMap[answers.age] || answers.age;
  const accent = accentMap[answers.accent] || answers.accent;
  const personality = personalityMap[answers.personality] || answers.personality;

  const prompt = `${accent}. ${gender}, ${age}. Studio quality. Persona: everyday person communicating naturally. Emotion: ${personality}. Natural conversational pace, warm and clear delivery.`;

  const response = await fetch("https://api.elevenlabs.io/v1/text-to-voice/design", {
    method: "POST",
    headers: { "xi-api-key": API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ voice_description: prompt, auto_generate_text: true }),
  });
  if (!response.ok) { const err = await response.text(); throw new Error(err); }
  const data = await response.json();
  return data.previews;
}

async function speakText(text, voiceId) {
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: { "xi-api-key": API_KEY, "Content-Type": "application/json", "accept": "audio/mpeg" },
    body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
  });
  if (!response.ok) { const err = await response.text(); throw new Error(err); }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export default function MyVoice() {
  const [screen, setScreen] = useState(
    localStorage.getItem("myvoice_id") || localStorage.getItem("myvoice_generated_id")
      ? "main"
      : "splash"
  );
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
    if (currentAudio.current) { currentAudio.current.pause(); currentAudio.current = null; }
    setScreen("splash"); setStep(0); setAnswers({}); setPreviews([]);
    setSelectedPreview(null); setError(null); setGenerating(false); setPreviewPlaying(null);
  };

  const playPreview = (voiceId, base64) => {
    if (currentAudio.current) { currentAudio.current.pause(); currentAudio.current = null; }
    if (previewPlaying === voiceId) { setPreviewPlaying(null); return; }
    const audio = new Audio("data:audio/mpeg;base64," + base64);
    currentAudio.current = audio;
    setPreviewPlaying(voiceId);
    audio.play();
    audio.onended = () => { setPreviewPlaying(null); currentAudio.current = null; };
  };

  const handleChoice = async (choice) => {
    const newAnswers = { ...answers, [currentStepKey]: choice };
    setAnswers(newAnswers);
    if (step < STEPS.length - 2) {
      setStep(step + 1);
    } else {
      setGenerating(true); setError(null);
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
    if (currentAudio.current) { currentAudio.current.pause(); currentAudio.current = null; }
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
          body: JSON.stringify({ voice_name: "MyVoice", voice_description: "A personal AAC voice designed by the user", generated_voice_id: generatedId }),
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
      <div style={s.page}>
        <div style={s.splashWrap}>
          <div style={s.waveform}>
            {[4,8,13,9,14,6,11,7,12,5,10,8,13].map((h,i) => (
              <div key={i} style={{...s.waveBar, height:h*4, animationDelay:`${i*0.08}s`}}/>
            ))}
          </div>
          <h1 style={s.splashTitle}>MyVoice</h1>
          <p style={s.splashSub}>Your words. Your voice. Finally.</p>
          <button style={s.btn} onClick={() => setScreen("onboarding")}>Get started →</button>
          <p style={s.note}>Designed for people who can't speak but have a lot to say</p>
        </div>
      </div>
    );
  }

  // GENERATING
  if (screen === "onboarding" && generating) {
    return (
      <div style={s.page}>
        <div style={{textAlign:"center"}}>
          <div style={s.spinner}>
            {[0,1,2,3,4,5,6,7].map(i => (
              <div key={i} style={{...s.spinDot, transform:`rotate(${i*45}deg) translateY(-28px)`, animationDelay:`${i*0.1}s`}}/>
            ))}
          </div>
          <h2 style={s.genTitle}>Crafting your voice…</h2>
          <p style={s.muted}>Building something that sounds like you</p>
        </div>
      </div>
    );
  }

  // ONBOARDING — top aligned, no jumping
  if (screen === "onboarding") {
    const isPreview = currentStepKey === "preview";
    const opt = !isPreview ? OPTIONS[currentStepKey] : null;

    return (
      <div style={s.onboardPage}>
        <div style={s.onboardInner}>
          <div style={s.dots}>
            {STEPS.slice(0,-1).map((_,i) => (
              <div key={i} style={{...s.dot, background: i <= step ? LILAC : "rgba(255,255,255,0.15)"}}/>
            ))}
          </div>

          {!isPreview && (
            <>
              <div style={s.stepNum}>Step {step + 1} of {STEPS.length - 1}</div>
              <h2 style={s.stepTitle}>{opt.label}</h2>
              <p style={{...s.muted, marginBottom:24}}>{opt.sub}</p>
              <div style={s.choices}>
                {opt.choices.map((c) => (
                  <button key={c.label} style={s.choiceBtn} onClick={() => handleChoice(c.label)}>
                    <span style={s.choiceIcon}>{c.icon}</span>
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
              {step > 0 && <button style={s.ghost} onClick={() => setStep(step-1)}>← Back</button>}
            </>
          )}

          {isPreview && (
            <>
              <h2 style={s.stepTitle}>This could be your voice</h2>
              <p style={{...s.muted, marginBottom:24}}>Three voices made just for you. Press ▶ to hear each one.</p>
              {error && <p style={s.error}>{error}</p>}
              <div style={s.previewList}>
                {previews.map((p,i) => (
                  <div
                    key={p.generated_voice_id}
                    style={{...s.previewCard, border: selectedPreview===p.generated_voice_id ? `2px solid ${LILAC}` : `2px solid ${BORDER}`}}
                    onClick={() => setSelectedPreview(p.generated_voice_id)}
                  >
                    <div style={s.previewLeft}>
                      <button
                        style={{...s.playBtn, background: previewPlaying===p.generated_voice_id ? "#fff" : LILAC}}
                        onClick={(e) => { e.stopPropagation(); playPreview(p.generated_voice_id, p.audio_base_64); }}
                      >
                        {previewPlaying===p.generated_voice_id ? "■" : "▶"}
                      </button>
                      <div>
                        <div style={s.previewName}>Voice {i+1}</div>
                        <div style={s.muted}>{previewPlaying===p.generated_voice_id ? "Playing… tap to stop" : "Tap to hear"}</div>
                      </div>
                    </div>
                    {selectedPreview===p.generated_voice_id && <div style={s.check}>✓</div>}
                  </div>
                ))}
              </div>
              <button style={{...s.btn, opacity: selectedPreview ? 1 : 0.4, marginTop:8}} onClick={handleSelectVoice} disabled={!selectedPreview}>
                This is my voice →
              </button>
              <button style={s.ghost} onClick={resetApp}>← Start over</button>
            </>
          )}
        </div>
      </div>
    );
  }

  // MAIN
  return (
    <div style={s.mainPage}>
      <div style={s.header}>
        <div style={s.headerLeft}>
          <div style={s.logo}>M</div>
          <div>
            <div style={s.appName}>MyVoice</div>
            <div style={s.muted}>Your personal voice is ready</div>
          </div>
        </div>
        <button style={s.urgentBtn} onClick={() => handleSpeak("I need immediate help")}>🆘</button>
      </div>

      {error && (
        <div style={{textAlign:"center", padding:"8px 20px"}}>
          <p style={s.error}>{error}</p>
          <button style={s.ghost} onClick={resetApp}>← Start over</button>
        </div>
      )}

      <div style={s.typeArea}>
        <textarea
          style={s.textarea}
          placeholder="Type what you want to say…"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => { if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();handleSpeak(inputText);setInputText("");} }}
          rows={3}
        />
        <button style={{...s.btn, opacity: speaking?0.7:1}} onClick={() => { handleSpeak(inputText); setInputText(""); }}>
          {speaking ? (
            <div style={s.wave}>{[1,2,3,4,5].map(i=><div key={i} style={{...s.waveBarSmall, animationDelay:`${i*0.1}s`}}/>)}</div>
          ) : (
            <span style={s.speakLabel}>▶ Speak</span>
          )}
        </button>
      </div>

      {history.length > 0 && (
        <div style={s.recentRow}>
          <div style={s.sectionLabel}>Recent</div>
          <div style={s.scroll}>
            {history.slice(0,4).map((h,i) => (
              <button key={i} style={s.chip} onClick={() => handleSpeak(h)}>
                {h.length>22 ? h.slice(0,22)+"…" : h}
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={s.phraseSection}>
        <div style={s.tabs}>
          {Object.keys(PHRASES).map((tab) => (
            <button
              key={tab}
              style={{...s.tab, ...(activeTab===tab ? s.tabOn : {})}}
              onClick={() => setActiveTab(tab)}
            >
              {TAB_ICONS[tab]} {TAB_SHORT[tab]}
            </button>
          ))}
        </div>
        <div style={s.grid}>
          {PHRASES[activeTab].map((phrase) => (
            <button key={phrase} style={s.phraseBtn} onClick={() => handleSpeak(phrase)}>
              {phrase}
            </button>
          ))}
        </div>
      </div>

      <div style={s.footer}>
        <button style={s.ghostSmall} onClick={resetApp}>Change my voice</button>
      </div>
    </div>
  );
}

const serif = "'DM Serif Display', Georgia, serif";
const sans = "'DM Sans', system-ui, sans-serif";
const LILAC = "#c4b5fd";
const LILAC_BG = "rgba(196,181,253,0.12)";
const WARM_BG = "rgba(240,236,228,0.10)";
const WARM_BORDER = "rgba(240,236,228,0.18)";
const BG = "#0e0e0f";
const TEXT = "#f5f5f0";
const BORDER = "rgba(255,255,255,0.1)";

const s = {
  page: { minHeight:"100vh", background:BG, display:"flex", alignItems:"center", justifyContent:"center", fontFamily:sans, padding:24 },
  onboardPage: { minHeight:"100vh", background:BG, fontFamily:sans, padding:"60px 24px 40px", display:"flex", justifyContent:"center" },
  onboardInner: { width:"100%", maxWidth:420 },
  mainPage: { minHeight:"100vh", background:BG, display:"flex", flexDirection:"column", fontFamily:sans, maxWidth:480, margin:"0 auto", paddingBottom:40 },
  splashWrap: { textAlign:"center", maxWidth:360, width:"100%" },
  waveform: { display:"flex", alignItems:"center", gap:4, height:60, justifyContent:"center", marginBottom:32 },
  waveBar: { width:4, borderRadius:2, background:LILAC, animation:"pulse 1.4s ease-in-out infinite alternate" },
  splashTitle: { fontSize:52, fontWeight:"400", color:TEXT, margin:"0 0 12px", letterSpacing:"-0.5px", fontFamily:serif },
  splashSub: { fontSize:16, color:"rgba(245,245,240,0.5)", margin:"0 0 48px" },
  note: { fontSize:13, color:"rgba(245,245,240,0.25)", lineHeight:1.5, marginTop:20 },
  spinner: { position:"relative", width:80, height:80, margin:"0 auto 32px" },
  spinDot: { position:"absolute", top:"50%", left:"50%", width:8, height:8, borderRadius:"50%", background:LILAC, marginLeft:-4, marginTop:-4, animation:"pulse 1s ease-in-out infinite alternate" },
  genTitle: { fontSize:26, fontWeight:"400", color:TEXT, margin:"0 0 8px", fontFamily:serif },
  muted: { fontSize:13, color:"rgba(245,245,240,0.4)", margin:0 },
  error: { color:"#ff6b6b", fontSize:13, margin:"0 0 12px" },
  dots: { display:"flex", gap:8, marginBottom:28 },
  dot: { width:8, height:8, borderRadius:"50%", transition:"background 0.3s" },
  stepNum: { fontSize:11, color:"rgba(245,245,240,0.3)", letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:10 },
  stepTitle: { fontSize:28, fontWeight:"400", color:TEXT, margin:"0 0 6px", lineHeight:1.2, fontFamily:serif },
  choices: { display:"flex", flexDirection:"column", gap:10, marginBottom:8 },
  choiceBtn: { background:WARM_BG, border:`1px solid ${WARM_BORDER}`, borderRadius:12, padding:"13px 16px", color:TEXT, fontSize:15, cursor:"pointer", textAlign:"left", fontFamily:sans, display:"flex", alignItems:"center", gap:12 },
  choiceIcon: { fontSize:20, flexShrink:0 },
  btn: { background:LILAC, color:BG, border:"none", borderRadius:100, padding:"16px 40px", fontSize:16, fontWeight:"600", cursor:"pointer", display:"block", width:"100%", fontFamily:sans, transition:"opacity 0.2s" },
  ghost: { background:"none", border:"none", color:"rgba(245,245,240,0.3)", fontSize:14, cursor:"pointer", marginTop:16, fontFamily:sans, padding:0, display:"block" },
  ghostSmall: { background:"none", border:"none", color:"rgba(245,245,240,0.2)", fontSize:13, cursor:"pointer", fontFamily:sans },
  previewList: { display:"flex", flexDirection:"column", gap:10, marginBottom:20 },
  previewCard: { borderRadius:12, padding:"14px 16px", background:WARM_BG, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"space-between", transition:"border-color 0.2s" },
  previewLeft: { display:"flex", alignItems:"center", gap:14 },
  playBtn: { width:40, height:40, borderRadius:"50%", border:"none", cursor:"pointer", fontSize:14, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, transition:"background 0.2s" },
  previewName: { color:TEXT, fontSize:15, fontWeight:"500", marginBottom:2 },
  check: { color:LILAC, fontSize:18, fontWeight:"bold" },
  header: { display:"flex", alignItems:"center", justifyContent:"space-between", padding:"20px 20px 16px", borderBottom:`1px solid ${BORDER}` },
  headerLeft: { display:"flex", alignItems:"center", gap:12 },
  logo: { width:36, height:36, borderRadius:10, background:LILAC, color:BG, display:"flex", alignItems:"center", justifyContent:"center", fontWeight:"600", fontSize:16 },
  appName: { color:TEXT, fontSize:15, fontWeight:"600", fontFamily:serif },
  urgentBtn: { background:"#2a0a0a", border:"1px solid #5a1a1a", borderRadius:10, width:44, height:44, fontSize:20, cursor:"pointer" },
  typeArea: { padding:"20px 20px 0", display:"flex", flexDirection:"column", gap:12 },
  textarea: { background:WARM_BG, border:`1px solid ${WARM_BORDER}`, borderRadius:14, padding:"16px", color:TEXT, fontSize:17, fontFamily:sans, resize:"none", outline:"none", lineHeight:1.5 },
  speakLabel: { color:BG, fontSize:16, fontWeight:"600", fontFamily:sans },
  wave: { display:"flex", alignItems:"center", gap:4, height:24 },
  waveBarSmall: { width:4, height:"100%", background:BG, borderRadius:2, animation:"pulse 0.6s ease-in-out infinite alternate" },
  recentRow: { padding:"16px 20px 0" },
  sectionLabel: { color:"rgba(245,245,240,0.25)", fontSize:11, letterSpacing:"0.12em", textTransform:"uppercase", marginBottom:10 },
  scroll: { display:"flex", gap:8, overflowX:"auto", paddingBottom:4 },
  chip: { background:WARM_BG, border:`1px solid ${WARM_BORDER}`, borderRadius:100, padding:"8px 14px", color:"rgba(245,245,240,0.6)", fontSize:13, cursor:"pointer", whiteSpace:"nowrap", fontFamily:sans, flexShrink:0 },
  phraseSection: { padding:"20px 20px 0", flex:1 },
  tabs: { display:"flex", gap:8, marginBottom:14, overflowX:"auto" },
  tab: { background:"none", border:`1px solid ${BORDER}`, borderRadius:100, padding:"7px 12px", color:"rgba(245,245,240,0.4)", fontSize:12, cursor:"pointer", whiteSpace:"nowrap", fontFamily:sans, display:"flex", alignItems:"center", gap:4, flexShrink:0 },
  tabOn: { background:LILAC_BG, borderColor:LILAC, color:LILAC },
  grid: { display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 },
  phraseBtn: { background:WARM_BG, border:`1px solid ${WARM_BORDER}`, borderRadius:12, padding:"14px 12px", color:TEXT, fontSize:14, cursor:"pointer", textAlign:"left", fontFamily:sans, lineHeight:1.4 },
  footer: { padding:"24px 20px 0", display:"flex", justifyContent:"center" },
};

const styleEl = document.createElement("style");
styleEl.innerHTML = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@400;500;600&display=swap');
  @keyframes pulse { from { transform: scaleY(0.4); opacity: 0.6; } to { transform: scaleY(1); opacity: 1; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: #0e0e0f; overflow-x: hidden; }
  textarea::placeholder { color: rgba(245,245,240,0.2); }
  textarea:focus { border-color: rgba(196,181,253,0.5) !important; }
  button:hover { filter: brightness(1.08); }
  ::-webkit-scrollbar { display: none; }
`;
document.head.appendChild(styleEl);
