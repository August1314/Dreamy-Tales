import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BookOpen, 
  Sparkles, 
  Plus, 
  LogOut, 
  LogIn, 
  Mic, 
  ChevronRight, 
  ChevronLeft,
  Volume2,
  Trash2,
  Settings, // Added
  X,
  Lock, // Added
  Clock, // Added
  BarChart // Added
} from 'lucide-react';
import { useAuth } from './hooks/useAuth';
import { useStories, Story } from './hooks/useStories';
import { signIn, logout, db, storage } from './lib/firebase';
import { generateStory, generateSpeechAsBlob, generateImage } from './lib/gemini';
import { collection, addDoc, serverTimestamp, doc, getDocs, deleteDoc, getDoc, updateDoc, query, orderBy, setDoc, increment } from 'firebase/firestore'; 
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { useAudioRecorder } from './hooks/useAudioRecorder';
import { useParentalData, UserSettings, ReadingProgress } from './hooks/useParentalData'; // Added

// --- Components ---

function Navbar({ user, onOpenParental }: { user: any, onOpenParental: () => void }) {
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      await signIn();
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <nav className="flex flex-col md:flex-row items-center justify-between px-8 py-8 gap-4">
      <div className="flex items-center gap-3 cursor-pointer group" onClick={() => window.location.reload()}>
        <div className="w-12 h-12 bg-bento-red border-4 border-bento-text rounded-2xl flex items-center justify-center text-white rotate-3 shadow-[4px_4px_0px_0px_#1E293B] group-hover:rotate-0 transition-transform">
          <BookOpen size={28} />
        </div>
        <div>
          <h1 className="text-2xl md:text-4xl text-bento-red leading-none break-words">Dreamy Tales</h1>
          <p className="text-[10px] md:text-xs font-black text-slate-500 uppercase tracking-widest mt-1">Magic Library • Active Reader</p>
        </div>
      </div>
      <div className="flex items-center gap-4">
        {user ? (
          <>
            <button onClick={onOpenParental} className="p-3 bg-white border-4 border-bento-text rounded-2xl hover:bg-slate-50 transition-colors shadow-[4px_4px_0px_0px_#1E293B]">
              <Lock size={20} className="text-bento-text" />
            </button>
            <div className="flex items-center gap-2 bg-white border-4 border-bento-teal rounded-2xl px-4 py-2 shadow-[4px_4px_0px_0px_#4ECDC4]">
              <img src={user.photoURL} alt={user.displayName} className="w-8 h-8 rounded-full border-2 border-bento-text" referrerPolicy="no-referrer" />
              <span className="font-black text-xs uppercase hidden md:block">{user.displayName.split(' ')[0]}</span>
            </div>
            <button onClick={logout} className="p-2 text-slate-500 hover:text-bento-red transition-colors">
              <LogOut size={24} />
            </button>
          </>
        ) : (
          <button 
            onClick={handleLogin} 
            disabled={isLoggingIn}
            className="btn-primary disabled:opacity-50"
          >
            {isLoggingIn ? <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <LogIn size={20} />}
            {isLoggingIn ? "Logging in..." : "Login"}
          </button>
        )}
      </div>
    </nav>
  );
}

function Loader() {
  return (
    <div className="flex flex-col items-center justify-center p-20 gap-4">
      <motion.div animate={{ rotate: 360, scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 2 }}>
        <Sparkles size={64} className="text-bento-yellow" />
      </motion.div>
      <p className="text-xl font-black text-bento-text uppercase tracking-widest">Generating Magic...</p>
    </div>
  );
}

// --- Main Views ---

export default function App() {
  const { user, loading: authLoading } = useAuth();
  const { stories, loading: storiesLoading } = useStories();
  const { settings } = useParentalData(user?.uid);
  const [view, setView] = useState<'library' | 'read' | 'create' | 'record' | 'parental'>('library');
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [showGate, setShowGate] = useState(false);
  const [gateAnswer, setGateAnswer] = useState('');
  const [gatePuzzle, setGatePuzzle] = useState({ a: 0, b: 0 });
  const [quotaExhausted, setQuotaExhausted] = useState(false);

  if (authLoading) return <div className="h-screen flex items-center justify-center bg-brand-blue"><Loader /></div>;

  const handleOpenParental = () => {
    const a = Math.floor(Math.random() * 10) + 5;
    const b = Math.floor(Math.random() * 10) + 5;
    setGatePuzzle({ a, b });
    setShowGate(true);
  };

  const handleGateSubmit = () => {
    if (parseInt(gateAnswer) === gatePuzzle.a + gatePuzzle.b) {
      setView('parental');
      setShowGate(false);
      setGateAnswer('');
    } else {
      alert("Hhmmm, that's not quite right. Are you a grown-up?");
    }
  };

  return (
    <div className="min-h-screen pb-20">
      <Navbar user={user} onOpenParental={handleOpenParental} />
      
      <main className="max-w-6xl mx-auto px-6">
        <AnimatePresence mode="wait">
          {quotaExhausted && (
            <motion.div 
              key="quota-error"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="fixed inset-0 z-[300] flex items-center justify-center bg-bento-text/50 backdrop-blur-sm p-6"
            >
              <div className="bg-white border-8 border-bento-text rounded-[40px] p-6 md:p-10 max-w-md w-full shadow-[16px_16px_0px_0px_#1E293B] overflow-hidden text-center">
                <div className="w-20 h-20 bg-bento-red/10 text-bento-red rounded-full flex items-center justify-center mx-auto mb-6">
                  <Clock size={40} />
                </div>
                <h3 className="text-2xl md:text-3xl mb-4 font-black">Magic is Resting!</h3>
                <p className="text-slate-500 mb-8 font-medium">
                  The AI library has reached its daily limit. Magic needs a little rest before it can cast more spells. 
                  Please try again in a little while!
                </p>
                <button 
                  onClick={() => setQuotaExhausted(false)} 
                  className="w-full btn-primary py-4 text-xl"
                >
                  Understood
                </button>
              </div>
            </motion.div>
          )}

          {showGate && (
            <motion.div 
              key="gate"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="fixed inset-0 z-[200] flex items-center justify-center bg-bento-text/50 backdrop-blur-sm p-6"
            >
              <div className="bg-white border-8 border-bento-text rounded-[40px] p-6 md:p-10 max-w-md w-full shadow-[16px_16px_0px_0px_#1E293B] overflow-hidden">
                <h3 className="text-2xl md:text-3xl mb-4 text-center break-words">Grown-ups Only!</h3>
                <p className="text-slate-500 text-center mb-8 font-bold break-words">Please solve this puzzle to enter:</p>
                <div className="text-5xl font-black text-center mb-10 text-bento-red">
                  {gatePuzzle.a} + {gatePuzzle.b} = ?
                </div>
                <input 
                  type="number" 
                  autoFocus
                  className="w-full text-center text-4xl p-6 border-8 border-bento-text rounded-3xl mb-8 outline-none focus:bg-bento-bg"
                  value={gateAnswer}
                  onChange={e => setGateAnswer(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleGateSubmit()}
                />
                <div className="flex gap-4">
                  <button onClick={() => setShowGate(false)} className="flex-1 py-4 font-black uppercase text-slate-400">Cancel</button>
                  <button onClick={handleGateSubmit} className="flex-1 btn-primary">Enter</button>
                </div>
              </div>
            </motion.div>
          )}

          {!user ? (
            <motion.section 
              key="landing"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex flex-col items-center justify-center py-20 text-center"
            >
              <div className="w-32 h-32 bg-white rounded-full flex items-center justify-center shadow-2xl mb-8 border-4 border-brand-orange">
                <Sparkles size={64} className="text-brand-orange animate-pulse" />
              </div>
              <h2 className="text-5xl mb-6 max-w-2xl leading-tight">Magic Stories for Curious Little Hearts</h2>
              <p className="text-xl text-slate-600 mb-10 max-w-lg">
                Create, read, and listen to unique stories generated specifically for your child. 
                Record your own voice to make every bedtime special.
              </p>
              <button 
                onClick={async () => {
                  const btn = document.querySelector('button[disabled]'); // Simple way to target current context if needed
                  try {
                    await signIn();
                  } catch (e) {}
                }}
                className="bg-brand-orange text-white text-xl px-12 py-5 rounded-full font-bold shadow-xl hover:scale-105 transition-transform flex items-center gap-3"
              >
                <LogIn size={24} />
                Start Your Journey
              </button>
            </motion.section>
          ) : view === 'library' ? (
            <motion.section 
              key="library"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="py-10"
            >
              <div className="flex items-center justify-between mb-10">
                <div>
                  <h2 className="text-4xl">My Library</h2>
                  <p className="text-slate-500">Pick a world to explore today!</p>
                </div>
                {(!settings.disabledFeatures || !settings.disabledFeatures.includes('create')) && (
                  <button 
                    onClick={() => setView('create')}
                    className="btn-primary"
                  >
                    <Plus size={24} />
                    New Story
                  </button>
                )}
              </div>

              {storiesLoading ? <Loader /> : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
                  {stories
                    .filter(s => !settings.disabledStories || !settings.disabledStories.includes(s.id))
                    .map(story => (
                    <motion.div 
                      key={story.id} 
                      className="bento-card flex flex-col p-6"
                      whileHover={{ y: -5 }}
                    >
                      <div className="relative mb-6">
                        <img 
                          src={story.coverImageUrl || `https://picsum.photos/seed/${story.id}/400/300`} 
                          alt={story.title}
                          className="w-full h-56 object-cover rounded-[24px] border-4 border-bento-text"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute top-4 left-4 pill">
                          {story.ageRange}
                        </div>
                      </div>
                      <h3 className="text-2xl md:text-3xl mb-3 leading-tight break-words line-clamp-2">{story.title}</h3>
                      <p className="text-slate-600 font-medium mb-8 flex-grow line-clamp-3 break-words">
                        {story.description}
                      </p>
                      <div className="flex gap-4">
                         <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedStory(story);
                            setView('record');
                          }}
                          className="flex-1 bg-white border-4 border-bento-text rounded-2xl py-3 flex items-center justify-center hover:bg-slate-50 transition-colors shadow-[4px_4px_0px_0px_#1E293B]"
                        >
                          <Mic size={24} className="text-bento-teal" />
                        </button>
                        <button 
                          onClick={() => {
                            setSelectedStory(story);
                            setView('read');
                          }}
                          className="flex-[2] bg-bento-yellow border-4 border-bento-text rounded-2xl py-3 font-black uppercase tracking-widest shadow-[4px_4px_0px_0px_#1E293B]"
                        >
                          Read Story
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.section>
          ) : view === 'create' ? (
            <StoryCreator onBack={() => setView('library')} user={user} onQuotaError={() => setQuotaExhausted(true)} />
          ) : view === 'read' && selectedStory ? (
            <StoryReader story={selectedStory} onBack={() => setView('library')} user={user} onQuotaError={() => setQuotaExhausted(true)} />
          ) : view === 'record' && selectedStory ? (
            <ParentRecorder story={selectedStory} onBack={() => setView('library')} />
          ) : view === 'parental' ? (
            <ParentalControls onBack={() => setView('library')} user={user} stories={stories} />
          ) : null}
        </AnimatePresence>
      </main>
    </div>
  );
}

// --- View: Story Creator ---

function StoryCreator({ onBack, user, onQuotaError }: { onBack: () => void, user: any, onQuotaError: () => void }) {
  const [theme, setTheme] = useState('');
  const [ageRange, setAgeRange] = useState('3-5');
  const [heroName, setHeroName] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const startGeneration = async () => {
    setShowConfirm(false);
    setIsGenerating(true);
    try {
      const generated = await generateStory(theme, ageRange, heroName ? { heroName } : undefined);
      
      const coverImageUrl = await generateImage(`Children's book cover illustration for a story titled "${generated.title}". Theme: ${theme}. Style: High-quality professional storybook art.`);
      
      const storyRef = await addDoc(collection(db, 'stories'), {
        title: generated.title,
        description: generated.description,
        author: user.displayName,
        ageRange,
        coverImageUrl,
        createdAt: serverTimestamp(),
        createdBy: user.uid,
        customElements: heroName ? { heroName } : {}
      });

      for (const page of generated.pages) {
        const imageUrl = await generateImage(page.imagePrompt);
        await addDoc(collection(db, `stories/${storyRef.id}/pages`), {
          pageNumber: page.pageNumber,
          text: page.text,
          imagePrompt: page.imagePrompt,
          imageUrl
        });
      }

      onBack();
    } catch (error: any) {
      console.error(error);
      if (error.message === "QUOTA_EXCEEDED") {
        onQuotaError();
      } else {
        alert("Oops! The magic wand broke. Try again!");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="py-10 max-w-2xl mx-auto"
    >
      <AnimatePresence>
        {showConfirm && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="fixed inset-0 z-[250] flex items-center justify-center bg-bento-text/50 backdrop-blur-sm p-6"
          >
            <div className="bg-white border-8 border-bento-text rounded-[40px] p-8 max-w-md w-full shadow-[16px_16px_0px_0px_#1E293B]">
              <h3 className="text-2xl font-black mb-4">Magic Estimation</h3>
              <p className="text-slate-600 mb-6">
                To create this story, we'll need to cast <strong>7 powerful AI spells</strong> (1 for the story and 6 for the illustrations). 
                Each spell uses a bit of your daily magic quota.
              </p>
              <div className="bg-bento-bg p-4 rounded-2xl border-2 border-bento-text mb-8 text-sm">
                <p className="font-bold uppercase mb-2 text-[10px] tracking-widest text-slate-500">Spell Breakdown:</p>
                <ul className="space-y-1 text-slate-700">
                  <li className="flex justify-between"><span>📖 Story Generation</span> <span>1x</span></li>
                  <li className="flex justify-between"><span>🎨 Cover Art</span> <span>1x</span></li>
                  <li className="flex justify-between"><span>🖼️ Page Illustrations</span> <span>5x</span></li>
                </ul>
              </div>
              <div className="flex gap-4">
                <button onClick={() => setShowConfirm(false)} className="flex-1 py-4 font-black uppercase text-slate-400">Wait</button>
                <button onClick={startGeneration} className="flex-1 btn-primary">Go!</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button onClick={onBack} className="flex items-center gap-2 text-slate-500 mb-8 hover:text-brand-orange">
        <ChevronLeft size={20} /> Back to Library
      </button>

      <div className="bg-white border-8 border-bento-text rounded-[40px] p-10 shadow-[12px_12px_0px_0px_#1E293B] space-y-10">
        <div className="flex items-center gap-4 justify-center bg-bento-yellow border-4 border-bento-text py-4 px-6 rounded-3xl rotate-1 overflow-hidden">
          <Sparkles className="text-red-500 shrink-0" />
          <h2 className="text-2xl md:text-4xl text-center break-words">Story Maker</h2>
          <Sparkles className="text-red-500 shrink-0" />
        </div>
        
        <div className="space-y-4">
          <label className="block text-xl md:text-2xl font-black uppercase tracking-tight break-words">What's the adventure about?</label>
          <input 
            type="text" 
            placeholder="e.g. A brave dinosaur who loves broccoli" 
            className="w-full p-6 bg-bento-bg rounded-3xl border-4 border-bento-text outline-none text-xl font-bold shadow-[4px_4px_0px_0px_#1E293B]"
            value={theme}
            onChange={e => setTheme(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <label className="block text-xl font-black uppercase">Hero's Name</label>
            <input 
              type="text" 
              placeholder="e.g. Leo" 
              className="w-full p-6 bg-bento-bg rounded-3xl border-4 border-bento-text outline-none font-bold"
              value={heroName}
              onChange={e => setHeroName(e.target.value)}
            />
          </div>
          <div className="space-y-4">
            <label className="block text-xl font-black uppercase">Age Group</label>
            <select 
              className="w-full p-6 bg-bento-bg rounded-3xl border-4 border-bento-text outline-none font-bold appearance-none bg-white"
              value={ageRange}
              onChange={e => setAgeRange(e.target.value)}
            >
              <option value="0-2">0-2 years</option>
              <option value="3-5">3-5 years</option>
              <option value="6-8">6-8 years</option>
              <option value="9+">Big Kids</option>
            </select>
          </div>
        </div>

        <button 
          onClick={() => setShowConfirm(true)}
          disabled={isGenerating || !theme}
          className="w-full btn-primary py-8 text-2xl disabled:opacity-50"
        >
          {isGenerating ? <Loader /> : (
            <>
              <Sparkles size={32} />
              Cast the Magic Spell!
            </>
          )}
        </button>
      </div>
    </motion.div>
  );
}

// --- View: Story Reader ---

function hashText(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return hash.toString(36);
}

function StoryReader({ story, onBack, user, onQuotaError }: { story: Story, onBack: () => void, user: any, onQuotaError: () => void }) {
  const [pages, setPages] = useState<any[]>([]);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState(-1);
  const [loading, setLoading] = useState(true);
  const [sessionStartTime] = useState(Date.now());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { settings } = useParentalData(user.uid);

  useEffect(() => {
    const fetchPages = async () => {
      const q = query(collection(db, `stories/${story.id}/pages`), orderBy('pageNumber', 'asc'));
      const snapshot = await getDocs(q);
      setPages(snapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as any) })));
      setLoading(false);
    };
    fetchPages();

    // Mark as read once if started (or maybe at the end)
    const updateStartProgress = async () => {
      const progRef = doc(db, `users/${user.uid}/progress/${story.id}`);
      await setDoc(progRef, {
        storyId: story.id,
        readCount: increment(1),
        lastRead: serverTimestamp()
      }, { merge: true });
    };
    updateStartProgress();

    return () => {
      // Calculate time spent on cleanup
      const spent = Math.floor((Date.now() - sessionStartTime) / 1000);
      const updateTimeProgress = async () => {
         const progRef = doc(db, `users/${user.uid}/progress/${story.id}`);
         await setDoc(progRef, {
           totalTimeSpent: increment(spent)
         }, { merge: true });
      };
      updateTimeProgress();
    };
  }, [story.id, user.uid]);

  // Screen time check
  useEffect(() => {
    if (settings.screenTimeLimit > 0) {
      const limitMs = settings.screenTimeLimit * 60 * 1000;
      const timer = setTimeout(() => {
        alert("Time for a magic break! Let's rest our eyes for a bit. ✨");
        onBack();
      }, limitMs);
      return () => clearTimeout(timer);
    }
  }, [settings.screenTimeLimit]);

  const currentPage = pages[currentPageIndex];

  const handlePlay = async () => {
    if (isPlaying || isAudioLoading) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setIsPlaying(false);
      setIsAudioLoading(false);
      setCurrentWordIndex(-1);
      return;
    }

    try {
      const textHash = hashText(currentPage.text);
      let audioUrl = currentPage.audioUrl; 
      
      // Use cached audio if text hasn't changed
      const isCached = currentPage.audioUrl && currentPage.audioHash === textHash;

      if (!isCached) {
        setIsAudioLoading(true);
        const { blob, mimeType } = await generateSpeechAsBlob(currentPage.text);
        
        // Upload to Firebase Storage
        const storagePath = `stories/${story.id}/pages/${currentPageIndex}_${textHash}.wav`;
        const audioRefStorage = ref(storage, storagePath);
        await uploadBytes(audioRefStorage, blob, { contentType: mimeType });
        audioUrl = await getDownloadURL(audioRefStorage);
        
        // Update Firestore
        const pageRef = doc(db, `stories/${story.id}/pages/${currentPage.id}`);
        await updateDoc(pageRef, {
          audioUrl,
          audioHash: textHash
        });

        // Update local state so we don't re-upload if played again immediately
        const newPages = [...pages];
        newPages[currentPageIndex] = { ...currentPage, audioUrl, audioHash: textHash };
        setPages(newPages);
      }

      if (audioRef.current) {
        audioRef.current.src = audioUrl;
        audioRef.current.load();

        try {
          await new Promise((resolve, reject) => {
            if (!audioRef.current) return reject("No audio ref");
            const onCanPlay = () => {
              audioRef.current?.removeEventListener('canplay', onCanPlay);
              resolve(true);
            };
            const onError = (e: any) => {
              audioRef.current?.removeEventListener('error', onError);
              reject(e);
            };
            audioRef.current.addEventListener('canplay', onCanPlay);
            audioRef.current.addEventListener('error', onError);
            setTimeout(() => reject("Audio load timeout"), 5000);
          });

          const playPromise = audioRef.current.play();
          if (playPromise !== undefined) {
            await playPromise;
          }

          setIsPlaying(true);
          setIsAudioLoading(false);

          // Advanced Synchronization Logic: Character-weighted progress
          const words = currentPage.text.split(' ');
          const wordcharOffsets = words.map((w, i) => {
            const upTo = words.slice(0, i + 1).join(' ').length;
            return upTo;
          });
          const totalChars = currentPage.text.length;
          
          audioRef.current.ontimeupdate = () => {
            if (!audioRef.current || !audioRef.current.duration) return;
            
            // Adjust progress based on time
            const progress = audioRef.current.currentTime / audioRef.current.duration;
            const targetCharCount = progress * totalChars;
            
            // Find which word matches this character count
            let wordIndex = 0;
            for (let i = 0; i < wordcharOffsets.length; i++) {
              if (targetCharCount <= wordcharOffsets[i]) {
                wordIndex = i;
                break;
              }
              wordIndex = i;
            }
            
            setCurrentWordIndex(wordIndex);
          };

          audioRef.current.onended = () => {
            setIsPlaying(false);
            setCurrentWordIndex(-1);
            if (audioRef.current) audioRef.current.ontimeupdate = null;
          };
        } catch (loadError) {
          console.error("Audio load error:", loadError);
          setIsPlaying(false);
          setIsAudioLoading(false);
          alert("The magic voice is shy today! (Audio load failed)");
        }
      }
    } catch (error: any) {
      console.error("Audio handling error:", error);
      setIsPlaying(false);
      setIsAudioLoading(false);
      if (error.message === "QUOTA_EXCEEDED") {
        onQuotaError();
      } else {
        alert("The magic voice is resting. Please try again! ✨");
      }
    }
  };

  if (loading) return <Loader />;

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-bento-bg z-[100] flex flex-col p-6 overflow-hidden"
    >
      <audio ref={audioRef} hidden />
      
      <div className="grid grid-cols-12 grid-rows-6 gap-6 h-full">
        
        <div className="col-span-12 row-span-1 flex items-center justify-between">
          <button onClick={onBack} className="bento-card p-4 hover:bg-slate-100">
            <X size={32} />
          </button>
          <div className="bg-white border-4 border-bento-text rounded-2xl px-4 md:px-8 py-3 shadow-[4px_4px_0px_0px_#1E293B] max-w-[60%] overflow-hidden">
             <h3 className="text-xl md:text-3xl leading-none truncate">{story.title}</h3>
             <p className="text-[10px] md:text-xs font-black uppercase text-slate-500 tracking-tighter truncate">Chapter {currentPageIndex + 1} of {pages.length}</p>
          </div>
          <div className="w-16" />
        </div>

        <div className="col-span-12 lg:col-span-7 row-span-3 lg:row-span-5 bg-white border-4 border-bento-text rounded-[40px] shadow-[8px_8px_0px_0px_#1E293B] overflow-hidden relative">
          <div className="absolute top-6 left-6 pill z-10">
            Scene {String(currentPageIndex + 1).padStart(2, '0')}
          </div>
          <img 
            src={currentPage.imageUrl} 
            alt="Page Illustration" 
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>

        {/* Text Area Slot */}
        <div className="col-span-12 lg:col-span-5 row-span-2 lg:row-span-3 bg-white border-4 border-bento-text rounded-[32px] p-6 md:p-10 shadow-[8px_8px_0px_0px_#1E293B] flex flex-col overflow-auto">
          <div className="my-auto py-4">
            <p className="text-2xl md:text-3xl font-serif leading-relaxed tracking-tight text-slate-800 break-words">
              {currentPage.text.split(' ').map((word: string, i: number) => (
                <motion.span 
                  key={i}
                  className="inline-block mr-2 px-1 rounded-lg"
                  animate={{ 
                    color: i === currentWordIndex ? '#FF6B6B' : '#1E293B',
                    backgroundColor: i === currentWordIndex ? '#FFD93D' : 'transparent',
                    scale: i === currentWordIndex ? 1.05 : 1
                  }}
                  transition={{ duration: 0.2 }}
                >
                  {word}
                </motion.span>
              ))}
            </p>
          </div>
        </div>

        {/* Controls Slot */}
        <div className="col-span-12 lg:col-span-5 row-span-1 lg:row-span-2 grid grid-cols-3 gap-6">
          <button 
            onClick={() => setCurrentPageIndex(prev => Math.max(0, prev - 1))}
            disabled={currentPageIndex === 0}
            className="bg-white border-4 border-bento-text rounded-[24px] shadow-[6px_6px_0px_0px_#1E293B] flex items-center justify-center disabled:opacity-30 hover:-translate-y-1 transition-transform"
          >
            <ChevronLeft size={48} />
          </button>

          <button 
            onClick={handlePlay}
            disabled={isAudioLoading}
            className={`border-4 border-bento-text rounded-[24px] shadow-[6px_6px_0px_0px_#1E293B] flex items-center justify-center transition-all transform hover:-translate-y-1 disabled:opacity-50 ${isPlaying ? 'bg-bento-red text-white animate-pulse' : 'bg-bento-yellow text-bento-text'}`}
          >
            {isAudioLoading ? (
               <div className="w-12 h-12 border-4 border-bento-text border-t-transparent rounded-full animate-spin" />
            ) : isPlaying ? (
               <Volume2 size={56} />
            ) : (
               <BookOpen size={56} />
            )}
          </button>

          <button 
            onClick={() => {
              if (currentPageIndex < pages.length - 1) {
                setCurrentPageIndex(p => p + 1);
                setCurrentWordIndex(-1);
                setIsPlaying(false);
                audioRef.current?.pause();
              } else {
                onBack();
              }
            }}
            className="bg-bento-teal border-4 border-bento-text rounded-[24px] shadow-[6px_6px_0px_0px_#1E293B] flex items-center justify-center hover:-translate-y-1 transition-transform"
          >
            {currentPageIndex === pages.length - 1 ? <Sparkles size={48} /> : <ChevronRight size={48} />}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

// --- View: Parent Recorder ---

function ParentRecorder({ story, onBack }: { story: Story, onBack: () => void }) {
  const [pages, setPages] = useState<any[]>([]);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { isRecording, audioUrl, startRecording, stopRecording, uploadAudio } = useAudioRecorder();

  useEffect(() => {
    const fetchPages = async () => {
      const q = query(collection(db, `stories/${story.id}/pages`), orderBy('pageNumber', 'asc'));
      const snapshot = await getDocs(q);
      setPages(snapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as any) })));
      setLoading(false);
    };
    fetchPages();
  }, [story.id]);

  const handleSaveRecording = async () => {
    if (!audioUrl) return;
    setIsSaving(true);
    try {
      const page = pages[currentPageIndex];
      const firebaseUrl = await uploadAudio(`recordings/${story.id}/${page.id}.webm`);
      
      await updateDoc(doc(db, `stories/${story.id}/pages`, page.id), {
        audioUrl: firebaseUrl
      });

      setPages(prev => prev.map((p, i) => i === currentPageIndex ? { ...p, audioUrl: firebaseUrl } : p));
      alert("Voice saved successfully!");
    } catch (error) {
      console.error(error);
      alert("Failed to save magic voice.");
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) return <Loader />;

  const currentPage = pages[currentPageIndex];

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      className="py-10 max-w-5xl mx-auto"
    >
      <button onClick={onBack} className="flex items-center gap-2 text-slate-500 mb-8 hover:text-bento-red transition-colors font-bold uppercase tracking-widest text-xs">
        <ChevronLeft size={20} /> Finish Recording
      </button>

      <div className="bg-white border-8 border-bento-text rounded-[40px] p-6 md:p-10 shadow-[12px_12px_0px_0px_#1E293B] flex flex-col md:flex-row gap-12 overflow-hidden">
        <div className="flex-1 min-w-0 space-y-6">
          <div className="aspect-square rounded-[32px] overflow-hidden border-4 border-bento-text shadow-[4px_4px_0px_0px_#1E293B]">
             <img src={currentPage.imageUrl} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <div className="p-6 md:p-10 bg-bento-bg border-4 border-bento-text rounded-3xl overflow-auto max-h-[300px] md:max-h-none flex flex-col">
            <div className="my-auto">
              <p className="text-xl md:text-2xl leading-relaxed text-slate-700 italic font-serif break-words">"{currentPage.text}"</p>
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-0 flex flex-col justify-center items-center gap-8 text-center bg-white overflow-hidden">
          <div className="bg-bento-red border-4 border-bento-text text-white p-6 rounded-3xl rotate-[-2deg] max-w-full">
            <h2 className="text-2xl md:text-3xl mb-1 break-words">Parent Voice</h2>
            <p className="text-[10px] md:text-sm font-bold opacity-90 uppercase tracking-widest break-words flex items-center justify-center gap-1">
              <span>Recording for</span>
              <span className="truncate max-w-[150px]">{story.title}</span>
            </p>
          </div>

          <div className="flex flex-col items-center gap-6">
            <button 
              onClick={isRecording ? stopRecording : startRecording}
              className={`w-32 h-32 rounded-full flex items-center justify-center transition-all border-4 border-bento-text shadow-[8px_8px_0px_0px_#1E293B] ${isRecording ? 'bg-white scale-110' : 'bg-white hover:bg-slate-50'} text-bento-text`}
            >
              {isRecording ? <div className="w-10 h-10 bg-red-600 rounded animate-pulse" /> : <Mic size={56} className="text-bento-teal" />}
            </button>
            <span className="font-black uppercase tracking-widest text-sm bg-bento-yellow border-2 border-bento-text px-4 py-1 rounded-full">
                {isRecording ? 'Recording Now' : 'Tap to Start'}
            </span>
          </div>

          {audioUrl && !isRecording && (
            <div className="w-full space-y-4">
              <audio src={audioUrl} controls className="w-full" />
              <button 
                onClick={handleSaveRecording}
                disabled={isSaving}
                className="btn-accent w-full"
              >
                {isSaving ? "Saving..." : "Save Recording"}
              </button>
            </div>
          )}

          <div className="flex items-center gap-6 w-full">
            <button 
              onClick={() => setCurrentPageIndex(p => Math.max(0, p - 1))}
              disabled={currentPageIndex === 0}
              className="flex-1 py-4 bg-white border-4 border-bento-text rounded-2xl font-black shadow-[4px_4px_0px_0px_#1E293B] disabled:opacity-30"
            >
              PREV
            </button>
             <button 
              onClick={() => setCurrentPageIndex(p => Math.min(pages.length - 1, p + 1))}
              disabled={currentPageIndex === pages.length - 1}
              className="flex-1 py-4 bg-white border-4 border-bento-text rounded-2xl font-black shadow-[4px_4px_0px_0px_#1E293B] disabled:opacity-30"
            >
              NEXT
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// --- View: Parental Controls ---

function ParentalControls({ onBack, user, stories }: { onBack: () => void, user: any, stories: Story[] }) {
  const { settings, progress, updateSettings } = useParentalData(user.uid);
  const [activeTab, setActiveTab] = useState<'progress' | 'content' | 'recordings'>('progress');

  const toggleStory = (storyId: string) => {
    const disabled = settings.disabledStories || [];
    const newDisabled = disabled.includes(storyId) 
      ? disabled.filter(id => id !== storyId)
      : [...disabled, storyId];
    updateSettings({ ...settings, disabledStories: newDisabled });
  };

  const setTimeLimit = (limit: number) => {
    updateSettings({ ...settings, screenTimeLimit: limit });
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="py-10"
    >
      <div className="flex flex-col md:flex-row items-center justify-between mb-10 gap-4">
        <button onClick={onBack} className="flex items-center gap-2 text-slate-500 hover:text-bento-red transition-colors font-bold uppercase text-xs shrink-0">
          <ChevronLeft size={20} /> Exit Parental Mode
        </button>
        <h2 className="text-2xl md:text-4xl text-bento-text text-center break-words">Parental Dashboard</h2>
        <div className="hidden lg:block w-20" />
      </div>

      <div className="grid grid-cols-12 gap-8">
        {/* Sidebar Tabs */}
        <div className="col-span-12 lg:col-span-3 space-y-4">
          <button 
            onClick={() => setActiveTab('progress')}
            className={`w-full p-4 md:p-6 bento-card flex items-center gap-4 transition-colors ${activeTab === 'progress' ? 'bg-bento-yellow' : 'bg-white'}`}
          >
            <BarChart size={24} className="shrink-0" />
            <span className="font-black text-base md:text-lg truncate">Progress</span>
          </button>
          <button 
            onClick={() => setActiveTab('content')}
            className={`w-full p-4 md:p-6 bento-card flex items-center gap-4 transition-colors ${activeTab === 'content' ? 'bg-bento-teal text-bento-text' : 'bg-white'}`}
          >
            <Settings size={24} className="shrink-0" />
            <span className="font-black text-base md:text-lg truncate">Content</span>
          </button>
          <button 
            onClick={() => setActiveTab('recordings')}
            className={`w-full p-4 md:p-6 bento-card flex items-center gap-4 transition-colors ${activeTab === 'recordings' ? 'bg-bento-red text-white' : 'bg-white'}`}
          >
            <Mic size={24} className="shrink-0" />
            <span className="font-black text-base md:text-lg truncate">Voiceovers</span>
          </button>

          <div className="bento-card p-6 bg-bento-bg">
            <div className="flex items-center gap-2 mb-4">
               <Clock className="text-bento-teal" />
               <span className="font-black uppercase text-xs">Screen Time</span>
            </div>
            <select 
              value={settings.screenTimeLimit}
              onChange={e => setTimeLimit(parseInt(e.target.value))}
              className="w-full p-4 border-4 border-bento-text rounded-2xl font-bold bg-white"
            >
              <option value={15}>15 Minutes</option>
              <option value={30}>30 Minutes</option>
              <option value={60}>1 Hour</option>
              <option value={120}>2 Hours</option>
              <option value={0}>Unlimited</option>
            </select>
          </div>
        </div>

        {/* Content Area */}
        <div className="col-span-12 lg:col-span-9 bento-card p-10 bg-white min-h-[600px]">
          {activeTab === 'progress' && (
            <div className="space-y-8">
              <h3 className="text-3xl border-b-4 border-bento-text pb-4">Reading Habits</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {progress.length === 0 ? <p className="text-slate-400">No reading activity recorded yet.</p> : progress.map(p => {
                  const story = stories.find(s => s.id === p.storyId);
                  return (
                    <div key={p.storyId} className="p-6 border-4 border-bento-text rounded-3xl bg-slate-50">
                      <h4 className="text-xl mb-4">{story?.title || 'Unknown Story'}</h4>
                      <div className="flex justify-between items-center text-sm font-bold opacity-70">
                        <span>Read Count: {p.readCount}</span>
                        <span>Time: {Math.floor(p.totalTimeSpent / 60)}m {p.totalTimeSpent % 60}s</span>
                      </div>
                      <div className="mt-4 h-3 bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full bg-bento-teal" style={{ width: `${Math.min(100, p.readCount * 10)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'content' && (
            <div className="space-y-8">
               <h3 className="text-3xl border-b-4 border-bento-text pb-4">Manage Stories</h3>
               <div className="space-y-4">
                 {stories.map(story => (
                    <div key={story.id} className="flex items-center justify-between p-4 border-4 border-bento-text rounded-2xl gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        <img src={story.coverImageUrl} className="w-12 h-12 rounded-lg object-cover shrink-0" />
                        <span className="font-bold truncate">{story.title}</span>
                      </div>
                      <button 
                        onClick={() => toggleStory(story.id)}
                        className={`px-6 py-2 rounded-xl font-black uppercase text-xs border-4 border-bento-text shadow-[2px_2px_0px_0px_#1E293B] ${settings.disabledStories.includes(story.id) ? 'bg-slate-200 text-slate-500' : 'bg-bento-teal text-bento-text'}`}
                      >
                        {settings.disabledStories.includes(story.id) ? 'Disabled' : 'Enabled'}
                      </button>
                    </div>
                 ))}
               </div>
            </div>
          )}

          {activeTab === 'recordings' && (
            <div className="space-y-8">
               <h3 className="text-3xl border-b-4 border-bento-text pb-4">Voiceover Review</h3>
               <p className="text-slate-500 font-bold mb-6 italic">Review or clear custom voice recordings for your stories.</p>
               <div className="space-y-4">
                  {stories.map(story => (
                    <div key={story.id} className="p-6 border-4 border-bento-text rounded-3xl bg-slate-50 flex items-center justify-between gap-4">
                       <div className="flex items-center gap-4 min-w-0">
                          <div className="w-10 h-10 bg-bento-red text-white rounded-full flex items-center justify-center shrink-0">
                            <Mic size={20} />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold truncate">{story.title}</p>
                            <p className="text-xs text-slate-500 uppercase font-black truncate">Multi-page Recording</p>
                          </div>
                       </div>
                       <button 
                        onClick={() => alert("Re-recording feature is available in the library by tapping the Mic icon on individual stories.")}
                        className="bg-white border-4 border-bento-text p-3 rounded-xl hover:bg-slate-100 shadow-[2px_2px_0px_0px_#1E293B]"
                       >
                         <ChevronRight size={20} />
                       </button>
                    </div>
                  ))}
               </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
