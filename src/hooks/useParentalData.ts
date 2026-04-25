import { useState, useEffect } from 'react';
import { doc, onSnapshot, setDoc, collection } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface UserSettings {
  screenTimeLimit: number; // in minutes
  disabledStories: string[];
  disabledFeatures: string[];
}

export interface ReadingProgress {
  storyId: string;
  readCount: number;
  totalTimeSpent: number; // in seconds
  lastRead: any;
}

export function useParentalData(userId: string | undefined) {
  const [settings, setSettings] = useState<UserSettings>({
    screenTimeLimit: 30,
    disabledStories: [],
    disabledFeatures: []
  });
  const [progress, setProgress] = useState<ReadingProgress[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    const setPath = `users/${userId}/settings/current`;
    const setUnsub = onSnapshot(doc(db, setPath), (snapshot) => {
      if (snapshot.exists()) {
        setSettings(snapshot.data() as UserSettings);
      } else {
        setDoc(doc(db, setPath), {
          screenTimeLimit: 30,
          disabledStories: [],
          disabledFeatures: []
        }).catch(err => handleFirestoreError(err, OperationType.WRITE, setPath));
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, setPath);
    });

    const progPath = `users/${userId}/progress`;
    const progUnsub = onSnapshot(collection(db, progPath), (snapshot) => {
      const data = snapshot.docs.map(d => d.data() as ReadingProgress);
      setProgress(data);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, progPath);
    });

    return () => {
      setUnsub();
      progUnsub();
    };
  }, [userId]);

  const updateSettings = async (newSettings: UserSettings) => {
    if (!userId) return;
    const path = `users/${userId}/settings/current`;
    try {
      await setDoc(doc(db, path), newSettings);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  return { settings, progress, loading, updateSettings };
}
