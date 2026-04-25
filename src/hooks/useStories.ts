import { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface Story {
  id: string;
  title: string;
  author: string;
  description: string;
  coverImageUrl: string;
  ageRange: string;
  createdAt: any;
  createdBy: string;
  customElements?: Record<string, string>;
}

export function useStories() {
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'stories'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as any) } as Story));
      setStories(data);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  return { stories, loading };
}
