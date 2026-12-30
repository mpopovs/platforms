'use client';
import { BASE_PATH } from '@/lib/base-path';
import { useState, useEffect, use, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { TeacherSurveyQuestion, TeacherSurvey } from '@/lib/types/viewer';
import { LikertScale } from '@/components/survey/likert-scale';

const UI_STRINGS: Record<string, { submit: string; submitting: string; thankYou: string; thankYouSub: string; errorTitle: string; loading: string; placeholderText: string; placeholderTextarea: string }> = {
  lv: { submit: 'Iesniegt', submitting: 'Sūta…', thankYou: 'Paldies!', thankYouSub: 'Jūsu atbildes ir reģistrētas.', errorTitle: 'Aptauja nav pieejama', loading: 'Ielādē aptauju…', placeholderText: 'Jūsu atbilde…', placeholderTextarea: 'Jūsu atbilde…' },
  en: { submit: 'Submit', submitting: 'Submitting…', thankYou: 'Thank you!', thankYouSub: 'Your responses have been recorded.', errorTitle: 'Survey unavailable', loading: 'Loading survey…', placeholderText: 'Your answer…', placeholderTextarea: 'Your answer…' },
  lt: { submit: 'Pateikti', submitting: 'Siunčiama…', thankYou: 'Ačiū!', thankYouSub: 'Jūsų atsakymai užregistruoti.', errorTitle: 'Apklausa nepasiekiama', loading: 'Kraunama apklausa…', placeholderText: 'Jūsų atsakymas…', placeholderTextarea: 'Jūsų atsakymas…' },
};
function ui(lang: string) { return UI_STRINGS[lang] ?? UI_STRINGS.en; }

interface SurveyData {
  survey: TeacherSurvey;
  viewerId: string;
}

export default function TeacherSurveyPage({
  params,
  searchParams,
}: {
  params: Promise<{ viewerId: string }>;
  searchParams: Promise<{ pin?: string; lang?: string }>;
}) {
  const { viewerId } = use(params);
  const { pin, lang: urlLang } = use(searchParams);
  const [lang, setLang] = useState(urlLang || 'en');
  const router = useRouter();

  const [data, setData] = useState<SurveyData | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<'questions' | 'submitting' | 'done' | 'error'>('questions');
  const [errorMsg, setErrorMsg] = useState('');

  const switchLang = useCallback((newLang: string) => {
    setLang(newLang);
    const url = new URL(window.location.href);
    url.searchParams.set('lang', newLang);
    router.replace(url.search, { scroll: false });
  }, [router]);

  useEffect(() => {
    fetch(`${BASE_PATH}/api/teacher-survey/${viewerId}`)
      .then(r => {
        if (!r.ok) throw new Error('Survey not found');
        return r.json();
      })
      .then(d => { setData(d); setLoading(false); })
      .catch(e => { setErrorMsg(e.message); setStep('error'); setLoading(false); });
  }, [viewerId]);

  function getText(map: Record<string, string> | undefined, fallback = '') {
    if (!map) return fallback;
    return map[lang] ?? map[Object.keys(map)[0]] ?? fallback;
  }

  function setAnswer(qId: string, value: string | string[]) {
    setAnswers(prev => ({ ...prev, [qId]: value }));
  }

  function toggleCheckbox(qId: string, option: string) {
    setAnswers(prev => {
      const cur = (prev[qId] as string[] | undefined) ?? [];
      return {
        ...prev,
        [qId]: cur.includes(option) ? cur.filter(o => o !== option) : [...cur, option],
      };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;

    // Validate required questions
    for (const q of data.survey.questions) {
      if (q.required) {
        const ans = answers[q.id];
        if (!ans || (Array.isArray(ans) ? ans.length === 0 : ans.trim() === '')) {
          alert(`Please answer: "${getText(q.text)}"`);
          return;
        }
      }
    }

    setStep('submitting');
    const payload = data.survey.questions.map(q => ({
      question_id: q.id,
      question_text: getText(q.text),
      value: answers[q.id] ?? (q.type === 'checkbox' ? [] : ''),
    }));

    try {
      const res = await fetch(`${BASE_PATH}/api/teacher-survey/${viewerId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: payload, pin: pin || null, lang }),
      });
      if (!res.ok) throw new Error('Failed to submit');
      setStep('done');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed');
      setStep('error');
    }
  }

  // Detect available languages from survey title keys
  const availableLangs: string[] = data?.survey?.title ? Object.keys(data.survey.title).filter(k => data.survey.title![k]) : [];
  const t = ui(lang);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-green-50">
        <div className="text-green-700 animate-pulse text-lg">{ui(lang).loading}</div>
      </div>
    );
  }

  if (step === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-red-50 p-6">
        <div className="text-center text-red-700">
          <p className="text-xl font-semibold mb-2">{t.errorTitle}</p>
          <p className="text-sm">{errorMsg}</p>
        </div>
      </div>
    );
  }

  if (step === 'done') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-green-50 p-6">
        <div className="text-center">
          <div className="text-5xl mb-4">✅</div>
          <p className="text-2xl font-bold text-green-800 mb-2">{t.thankYou}</p>
          <p className="text-green-600">{t.thankYouSub}</p>
        </div>
      </div>
    );
  }

  if (!data) return null;
  const { survey } = data;
  const title = getText(survey.title, 'Teacher Survey');

  return (
    <div className="min-h-screen bg-green-50 pb-16">
      {/* Header */}
      <div className="bg-green-700 text-white px-6 py-5 shadow">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">{title}</h1>
            {pin && <p className="text-green-200 text-sm mt-0.5">PIN: {pin}</p>}
          </div>
          {availableLangs.length > 1 && (
            <div className="flex gap-1 flex-shrink-0 mt-0.5">
              {availableLangs.map(l => (
                <button key={l} onClick={() => switchLang(l)}
                  className={`px-2 py-0.5 rounded text-xs font-mono uppercase transition-colors ${
                    lang === l ? 'bg-white text-green-800 font-bold' : 'bg-green-600 text-green-100 hover:bg-green-500'
                  }`}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="max-w-xl mx-auto px-4 pt-6 space-y-6">
        {survey.questions.map((q, idx) => (
          <QuestionBlock
            key={q.id}
            index={idx + 1}
            question={q}
            lang={lang}
            value={answers[q.id]}
            onChange={(val) => setAnswer(q.id, val)}
            onToggle={(opt) => toggleCheckbox(q.id, opt)}
            getText={getText}
            placeholderText={t.placeholderText}
            placeholderTextarea={t.placeholderTextarea}
          />
        ))}

        <button
          type="submit"
          disabled={step === 'submitting'}
          className="w-full py-3 rounded-xl bg-green-700 hover:bg-green-800 text-white font-semibold text-lg transition-colors disabled:opacity-60"
        >
          {step === 'submitting' ? t.submitting : t.submit}
        </button>
      </form>
    </div>
  );
}

function QuestionBlock({
  index,
  question,
  lang,
  value,
  onChange,
  onToggle,
  getText,
  placeholderText,
  placeholderTextarea,
}: {
  index: number;
  question: TeacherSurveyQuestion;
  lang: string;
  value: string | string[] | undefined;
  onChange: (v: string | string[]) => void;
  onToggle: (option: string) => void;
  getText: (m: Record<string, string> | undefined, fallback?: string) => string;
  placeholderText: string;
  placeholderTextarea: string;
}) {
  const text = getText(question.text, `Question ${index}`);
  const checked = (value as string[] | undefined) ?? [];

  return (
    <div className="bg-white rounded-2xl shadow-sm p-5 border border-green-100">
      <p className="font-semibold text-gray-800 mb-3 leading-snug">
        <span className="text-green-600 mr-1">{index}.</span>
        {text}
        {question.required && <span className="text-red-500 ml-1">*</span>}
      </p>

      {question.type === 'open' && (
        <input
          type="text"
          className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
          placeholder={placeholderText}
          value={(value as string) ?? ''}
          onChange={e => onChange(e.target.value)}
        />
      )}

      {question.type === 'textarea' && (
        <textarea
          className="w-full border border-gray-200 rounded-xl p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-green-400"
          rows={6}
          placeholder={placeholderTextarea}
          value={(value as string) ?? ''}
          onChange={e => onChange(e.target.value)}
        />
      )}

      {question.type === 'checkbox' && (
        <div className="space-y-2">
          {(question.options ?? []).map((opt, i) => {
            const label = getText(opt, `Option ${i + 1}`);
            const isChecked = checked.includes(label);
            return (
              <label key={i} className="flex items-center gap-3 cursor-pointer group">
                <span className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors
                  ${isChecked ? 'bg-green-600 border-green-600' : 'border-gray-300 group-hover:border-green-400'}`}
                  onClick={() => onToggle(label)}>
                  {isChecked && (
                    <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </span>
                <span className="text-sm text-gray-700">{label}</span>
              </label>
            );
          })}
        </div>
      )}

      {question.type === 'likert' && (
        <LikertScale
          value={value !== undefined && value !== '' ? Number(value) : null}
          onChange={(v) => onChange(String(v))}
        />
      )}
    </div>
  );
}
