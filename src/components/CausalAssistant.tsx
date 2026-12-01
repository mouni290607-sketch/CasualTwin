import {
  Bot,
  Loader2,
  Mic,
  MicOff,
  Minimize2,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { askOptionalGeminiAssistant } from '../lib/authClient';
import {
  buildInterventionComparisons,
  evaluateCausalModel,
  generateDeterministicRecommendations,
} from '../simulation/causalEngine';
import {
  LAST_MAINTENANCE_DATE,
  MACHINE_NAME,
  getOperatingHours,
  getSensorStatus,
} from '../simulation/pumpEngine';
import { getScenarioById } from '../simulation/scenarios';
import {
  ActiveIntervention,
  NavSectionId,
  ScenarioId,
  SimulatedAlert,
  TelemetryPoint,
} from '../types/telemetry';

interface ChatMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  timestamp: string;
  source?: 'Internal Causal Knowledge' | 'Gemini AI Model';
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstanceLike;

interface CausalAssistantProps {
  latest: TelemetryPoint;
  alerts: SimulatedAlert[];
  isRunning: boolean;
  activeScenarioId: ScenarioId;
  activeIntervention: ActiveIntervention | null;
  onNavigate: (section: NavSectionId) => void;
}

const SUGGESTED_QUESTIONS = [
  'Why is the machine failure risk high?',
  'What does the causal graph show?',
  'What happens if I reduce motor load?',
  'Why is cooling efficiency important?',
  'How does the recommendation engine work?',
  'Correlation vs causation?',
];

export function CausalAssistant({
  latest,
  alerts,
  isRunning,
  activeScenarioId,
  activeIntervention,
  onNavigate,
}: CausalAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const initialWelcome: ChatMessage = {
    id: 'welcome',
    sender: 'assistant',
    text: `Welcome to CausalTwin AI Assistant. I answer questions using ${MACHINE_NAME}'s live simulated telemetry, deterministic causal equations, and prototype documentation (with optional Gemini API enhancement when configured).`,
    timestamp: latest.timeLabel,
    source: 'Internal Causal Knowledge',
  };

  const [messages, setMessages] = useState<ChatMessage[]>([initialWelcome]);

  const speechSupport = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  const ttsSupport = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen, isMinimized, isTyping]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (ttsSupport) {
        window.speechSynthesis.cancel();
      }
    };
  }, [ttsSupport]);

  const buildContextSnapshot = () => {
    const scenario = getScenarioById(activeScenarioId);
    return `Asset: ${MACHINE_NAME}, Scenario: ${scenario.name}, Condition: ${latest.condition}, Health: ${latest.machineHealth.toFixed(
      1
    )}%, Failure Risk: ${latest.failureRisk.toFixed(1)}%, Temp: ${latest.temperature.toFixed(
      1
    )} C, Vibration: ${latest.vibration.toFixed(2)} mm/s, Motor Load: ${latest.motorLoad.toFixed(
      1
    )}%, Cooling Eff: ${latest.coolingEfficiency.toFixed(1)}%, Lubrication: ${latest.lubrication.toFixed(
      1
    )}%, Speed: ${latest.operatingSpeed.toFixed(0)} RPM, Pressure: ${latest.pressure.toFixed(2)} bar.`;
  };

  const generateLocalReply = (query: string): string => {
    const q = query.toLowerCase().trim();
    const scenario = getScenarioById(activeScenarioId);
    const inputs = {
      coolingEfficiency: latest.coolingEfficiency,
      motorLoad: latest.motorLoad,
      lubrication: latest.lubrication,
      operatingSpeed: latest.operatingSpeed,
      pressure: latest.pressure,
      ambientTemperature: latest.ambientTemperature,
    };
    const evalResult = evaluateCausalModel(inputs);
    const recs = generateDeterministicRecommendations(inputs);
    const comparisons = buildInterventionComparisons(inputs);
    const topRec = recs[0];
    const smallestRec = recs.find((r) => r.isSmallestEffective) ?? topRec;

    if (q.includes('correlation') || q.includes('causation')) {
      return `Correlation only shows that two variables move together (e.g., high temperature and high pressure often co-occur), whereas causation models directional mechanism: changing Cooling Efficiency directly changes Machine Temperature, which then shifts Failure Risk. In CausalTwin, directed arrows represent simulated causal hypotheses rather than experimentally proven physical laws.`;
    }

    if (q.includes('what is causaltwin') || q.includes('prototype') || q.includes('about')) {
      return `CausalTwin ("Discover the Cause. Predict the Impact. Prevent the Failure.") is an interactive industrial digital-twin prototype for ${MACHINE_NAME}. It combines live simulated telemetry, a React Flow causal hypothesis graph, a What-If intervention simulator, a deterministic recommendation engine, reports with PDF/CSV export, and this assistant—all working without paid APIs.`;
    }

    if (q.includes('confidence')) {
      return `Confidence in CausalTwin (e.g., ${smallestRec.confidencePercent}%) is an illustrative deterministic model estimate computed from causal pathway coverage and remaining actuator headroom—not a statistical field guarantee.`;
    }

    if (q.includes('reset')) {
      return `To reset the simulation, click "Reset Simulation" on Overview or Data Monitor, "Reset" in the What-If Simulator, or "Reset Demo Data" in Settings. Scenario presets can also be reloaded instantly from the Overview bar.`;
    }

    if (q.includes('reduce motor load') || (q.includes('what happens') && q.includes('load'))) {
      const loadComp = comparisons.find((c) => c.targetParam === 'motorLoad');
      if (loadComp) {
        return `Under the simulated causal model, reducing motor load (${loadComp.magnitudeLabel}) lowers both Machine Temperature (to ${loadComp.resultingTemperature.toFixed(
          1
        )} °C) and Vibration (to ${loadComp.resultingVibration.toFixed(
          2
        )} mm/s), dropping simulated failure risk from ${loadComp.initialRisk.toFixed(
          1
        )}% to ${loadComp.predictedRisk.toFixed(1)}% (-${loadComp.riskReductionPts.toFixed(1)} pts).`;
      }
    }

    if (q.includes('cooling')) {
      const coolComp = comparisons.find((c) => c.targetParam === 'coolingEfficiency');
      return `Cooling efficiency (${latest.coolingEfficiency.toFixed(
        1
      )}%) controls heat rejection from the stator housing. Improving cooling efficiency (+10%) lowers simulated temperature to ${coolComp?.resultingTemperature.toFixed(
        1
      )} °C and drops failure risk to ${coolComp?.predictedRisk.toFixed(
        1
      )}% without reducing pump throughput.`;
    }

    if (q.includes('causal') && (q.includes('graph') || q.includes('show') || q.includes('path'))) {
      return `The Causal Explorer displays 8 nodes and 9 directed hypotheses: Cooling Efficiency and Motor Load drive Machine Temperature; Lubrication, Motor Load, and Operating Speed drive Vibration; and Temperature, Vibration, Pressure, and Motor Load drive Failure Risk. Dominant pathway right now: "${evalResult.topDriver.causalPath}" (+${evalResult.topDriver.riskPoints.toFixed(1)} pts).`;
    }

    if (q.includes('how') && (q.includes('calculat') || q.includes('risk') || q.includes('engine'))) {
      return `Failure Risk (${evalResult.failureRisk.toFixed(
        1
      )}%) is calculated deterministically by normalizing Temperature, Vibration, Pressure, and Motor Load against operating thresholds and summing weighted risk points (5% baseline floor + up to 30 thermal + 32 vibration + 15 pressure + 15 direct load). You can inspect the exact equations in Causal Explorer → Model Details.`;
    }

    if (q.includes('compare') || q.includes('what is an intervention') || q.includes('what-if')) {
      const summary = comparisons
        .map(
          (c) =>
            `${c.name} (${c.magnitudeLabel}, ${c.effortLevel} effort) → ${c.predictedRisk.toFixed(1)}% risk`
        )
        .join('; ');
      return `An intervention is a simulated adjustment to an upstream control parameter (like cooling efficiency, motor load, or lubrication). In the What-If Simulator, you can compare 3 standard interventions side-by-side: ${summary}.`;
    }

    if (q.includes('recommend') || q.includes('best') || q.includes('smallest')) {
      return `The recommendation engine ranks candidate actions via the deterministic causal model. Smallest effective recommendation right now: "${smallestRec.title}" (${smallestRec.magnitudeLabel}, ${smallestRec.effortLevel} effort), cutting simulated risk from ${smallestRec.initialRisk.toFixed(
        1
      )}% to ${smallestRec.predictedRisk.toFixed(1)}% (${smallestRec.confidencePercent}% illustrative confidence).`;
    }

    if (q.includes('sensor') || q.includes('status') || q.includes('alert') || q.includes('machine')) {
      const hours = getOperatingHours(latest.tick).toFixed(2);
      return `${MACHINE_NAME} is ${latest.condition} (Scenario: ${scenario.name}, ${
        isRunning ? 'Live' : 'Paused'
      }, ${hours} hrs, Last Maint: ${LAST_MAINTENANCE_DATE}). Readings: Temp ${latest.temperature.toFixed(
        1
      )} °C (${getSensorStatus('temperature', latest.temperature)}), Vibration ${latest.vibration.toFixed(
        2
      )} mm/s, Pressure ${latest.pressure.toFixed(2)} bar, Motor Load ${latest.motorLoad.toFixed(
        1
      )}%, Cooling ${latest.coolingEfficiency.toFixed(1)}%, Lubrication ${latest.lubrication.toFixed(
        1
      )}%, Speed ${latest.operatingSpeed.toFixed(0)} RPM. Active alerts: ${alerts.length}.`;
    }

    if (q.includes('risk') || q.includes('why') || q.includes('high') || q.includes('fail')) {
      const topTwo = evalResult.contributions
        .slice(0, 2)
        .map((c) => `${c.label} (+${c.riskPoints.toFixed(1)} pts)`)
        .join(' and ');
      return `Simulated Failure Risk is ${evalResult.failureRisk.toFixed(1)}% (${latest.condition}) under the "${scenario.name}" scenario. The primary contributors are ${topTwo}. ${evalResult.topDriver.explanation}`;
    }

    return `Current ${MACHINE_NAME} snapshot (${scenario.name}): Condition ${latest.condition}, Health ${latest.machineHealth.toFixed(
      1
    )}%, Failure Risk ${latest.failureRisk.toFixed(1)}%, Top Driver: ${
      evalResult.topDriver.label
    }. Ask about failure risk, causal graph, reducing motor load, cooling efficiency, comparing interventions, or how CausalTwin works.${
      activeIntervention ? ` (Active scenario: ${activeIntervention.label})` : ''
    }`;
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isTyping) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: latest.timeLabel,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setVoiceFeedback(null);
    setIsTyping(true);

    // Try optional Gemini API proxy first; fall back cleanly to deterministic local knowledge
    const geminiAttempt = await askOptionalGeminiAssistant(trimmed, buildContextSnapshot());
    const replyText =
      geminiAttempt.source === 'gemini' && geminiAttempt.answer
        ? geminiAttempt.answer
        : generateLocalReply(trimmed);
    const sourceLabel =
      geminiAttempt.source === 'gemini' && geminiAttempt.answer
        ? 'Gemini AI Model'
        : 'Internal Causal Knowledge';

    const botMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      sender: 'assistant',
      text: replyText,
      timestamp: latest.timeLabel,
      source: sourceLabel,
    };

    setMessages((prev) => [...prev, botMsg]);
    setIsTyping(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(inputText);
  };

  const handleToggleVoice = () => {
    setVoiceFeedback(null);

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    if (!speechSupport) {
      setVoiceFeedback(
        'Browser speech recognition is unavailable here. Please type your question in the input box.'
      );
      return;
    }

    try {
      const w = window as unknown as {
        SpeechRecognition?: SpeechRecognitionConstructor;
        webkitSpeechRecognition?: SpeechRecognitionConstructor;
      };
      const RecognitionCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!RecognitionCtor) {
        setVoiceFeedback('Speech recognition API unavailable. Typed chat remains fully active.');
        return;
      }

      const recognition = new RecognitionCtor();
      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0].transcript;
        }
        setInputText(transcript);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceFeedback('Microphone permission denied. You can edit or type your question below.');
        } else if (event.error === 'no-speech') {
          setVoiceFeedback('No speech detected. Try speaking again or type your question.');
        } else {
          setVoiceFeedback(`Voice input stopped (${event.error}). Typed chat remains available.`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceFeedback('Unable to start microphone input. Typed chat remains available.');
    }
  };

  const handleSpeakAnswer = (msg: ChatMessage) => {
    if (!ttsSupport) {
      setVoiceFeedback('Text-to-speech is not supported in this browser.');
      return;
    }
    if (speakingMsgId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(msg.text);
    utterance.rate = 1.0;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end">
      {isOpen && !isMinimized && (
        <section
          aria-label="CausalTwin AI Assistant"
          className="mb-3 w-[calc(100vw-2.5rem)] sm:w-[410px] h-[540px] max-h-[78vh] rounded-2xl bg-[#0A1224]/95 backdrop-blur-xl border border-cyan-500/40 shadow-2xl shadow-black/75 flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-800/90 flex items-center justify-between gap-2 bg-[#0D1730]/90">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center text-cyan-300 shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white truncate">
                  CausalTwin AI Assistant
                </h2>
                <p className="text-[11px] text-slate-400 truncate">
                  Understand your digital twin.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMessages([initialWelcome])}
                title="Clear chat"
                aria-label="Clear chat history"
                className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsMinimized(true)}
                title="Minimize"
                aria-label="Minimize assistant"
                className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close"
                aria-label="Close assistant"
                className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Nav Strip */}
          <div className="px-3 py-2 border-b border-slate-800/70 bg-slate-900/50 flex items-center gap-1.5 overflow-x-auto text-[11px]">
            <button
              type="button"
              onClick={() => onNavigate('causal-explorer')}
              className="px-2.5 py-1 rounded bg-slate-800/80 text-cyan-300 hover:bg-slate-700/80 whitespace-nowrap shrink-0"
            >
              Causal Graph
            </button>
            <button
              type="button"
              onClick={() => onNavigate('what-if')}
              className="px-2.5 py-1 rounded bg-slate-800/80 text-slate-200 hover:bg-slate-700/80 whitespace-nowrap shrink-0"
            >
              What-If
            </button>
            <button
              type="button"
              onClick={() => onNavigate('recommendations')}
              className="px-2.5 py-1 rounded bg-slate-800/80 text-slate-200 hover:bg-slate-700/80 whitespace-nowrap shrink-0"
            >
              Recommendations
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="px-2.5 py-1 rounded bg-slate-800/80 text-slate-200 hover:bg-slate-700/80 whitespace-nowrap shrink-0"
            >
              Reports
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-cyan-500 text-[#060B18] font-medium'
                      : 'bg-slate-900/90 border border-slate-800 text-slate-200'
                  }`}
                >
                  {msg.text}
                </div>

                <div className="mt-1 flex items-center gap-2 text-[10px] font-mono text-slate-500">
                  <span>{msg.timestamp}</span>
                  {msg.source && <span>· {msg.source}</span>}
                  {msg.sender === 'assistant' && ttsSupport && (
                    <button
                      type="button"
                      onClick={() => handleSpeakAnswer(msg)}
                      className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 ml-1"
                    >
                      {speakingMsgId === msg.id ? (
                        <>
                          <VolumeX className="w-3 h-3" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3 h-3" />
                          <span>Speak Answer</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="flex items-center gap-2 text-xs text-cyan-300 font-mono">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Analyzing digital twin state...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggested Prompts */}
          <div className="px-3 py-2 border-t border-slate-800/70 flex gap-1.5 overflow-x-auto">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="px-2.5 py-1 rounded-md border border-slate-700/90 bg-slate-900/70 text-[11px] text-slate-300 hover:border-cyan-500/40 hover:text-cyan-200 whitespace-nowrap shrink-0 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Voice Status / Error */}
          {voiceFeedback && (
            <div className="px-3.5 py-2 bg-amber-500/10 border-t border-amber-500/25 text-[11px] text-amber-200">
              {voiceFeedback}
            </div>
          )}
          {isListening && (
            <div className="px-3.5 py-1.5 bg-cyan-500/10 border-t border-cyan-500/25 text-[11px] font-mono text-cyan-300">
              Listening… speak clearly; transcript is editable before sending.
            </div>
          )}

          {/* Input Bar + Mic */}
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-slate-800/90 bg-[#081022] flex items-center gap-2"
          >
            <button
              type="button"
              onClick={handleToggleVoice}
              title={
                speechSupport
                  ? isListening
                    ? 'Stop voice input'
                    : 'Speak query into chat input'
                  : 'Voice input unsupported in this browser'
              }
              aria-label={isListening ? 'Stop microphone' : 'Start voice input'}
              className={`w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                isListening
                  ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ask CausalTwin..."
              aria-label="Ask CausalTwin assistant"
              className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-slate-900/90 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || isTyping}
              aria-label="Send message"
              className="w-9 h-9 rounded-lg flex items-center justify-center bg-cyan-500 text-[#060B18] hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}

      {/* Floating Circular Button */}
      <button
        type="button"
        onClick={() => {
          if (isMinimized) {
            setIsMinimized(false);
            setIsOpen(true);
          } else {
            setIsOpen((prev) => !prev);
          }
        }}
        title="Ask CausalTwin"
        aria-expanded={isOpen && !isMinimized}
        aria-label="Ask CausalTwin"
        className="w-14 h-14 rounded-full bg-[#0B162C] border-2 border-cyan-400/80 text-cyan-300 shadow-[0_0_28px_rgba(6,182,212,0.45)] hover:bg-cyan-500 hover:text-[#060B18] transition-all flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <Bot className="w-6 h-6" />
      </button>
    </div>
  );
}
