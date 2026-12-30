import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  extractLast4Digits,
  sanitizeMobile,
  type AwarenessArticle,
  type ComplaintInput,
  type ComplaintRecord,
  type ComplaintStatus,
  type PublicComplaintTracking,
  type TimelineEntry,
} from '../types/aqua';
import { DEFAULT_AWARENESS_ARTICLES } from './awarenessData';
import { db, handleFirestoreError, OperationType } from './firebase';

const RECEIPTS_STORAGE_KEY = 'aqua_connect_recent_receipts';

export interface LocalReceipt {
  complaintId: string;
  last4: string;
  category: string;
  ward: string;
  landmark: string;
  photoCount: number;
  status: ComplaintStatus;
  createdAtIso: string;
}

export function getRecentReceipts(): LocalReceipt[] {
  try {
    const raw = window.localStorage.getItem(RECEIPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function saveRecentReceipt(receipt: LocalReceipt): void {
  try {
    const existing = getRecentReceipts().filter((r) => r.complaintId !== receipt.complaintId);
    window.localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify([receipt, ...existing].slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }
}

export async function createComplaint(params: {
  complaintId: string;
  citizenUid: string;
  input: ComplaintInput;
  imageUrls: string[];
  imageStorageProviders: string[];
}): Promise<ComplaintRecord> {
  const { complaintId, citizenUid, input, imageUrls, imageStorageProviders } = params;
  const historyId = `HIST-${complaintId}-1`;
  const nowIso = new Date().toISOString();
  const cleanMobile = sanitizeMobile(input.mobile);
  const last4 = extractLast4Digits(cleanMobile);

  const complaint: ComplaintRecord = {
    complaintId,
    citizenId: citizenUid,
    citizenName: input.citizenName.trim().slice(0, 100),
    mobile: cleanMobile,
    ward: input.ward,
    locality: input.locality.trim().slice(0, 120),
    category: input.category,
    description: input.description.trim().slice(0, 2000),
    latitude: input.latitude,
    longitude: input.longitude,
    landmark: input.landmark.trim().slice(0, 200),
    imageUrls: imageUrls.slice(0, 3),
    imageStorageProviders: imageStorageProviders.slice(0, 3),
    observationDate: input.observationDate.trim().slice(0, 40),
    continuingIssue: Boolean(input.continuingIssue),
    status: 'Submitted',
    assignedEngineer: '',
    engineerRemarks: '',
    correctiveAction: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const initialTimelineEntry: TimelineEntry = {
    status: 'Submitted',
    remarks: 'Complaint registered by citizen via Aqua Connect portal.',
    updatedBy: 'Citizen Portal',
    timestampIso: nowIso,
  };

  const publicTracking: PublicComplaintTracking = {
    complaintId,
    ward: input.ward,
    locality: complaint.locality,
    landmark: complaint.landmark,
    category: input.category,
    observationDate: complaint.observationDate,
    continuingIssue: complaint.continuingIssue,
    status: 'Submitted',
    assignedEngineer: '',
    engineerRemarks: '',
    correctiveAction: '',
    verificationLast4: last4,
    imageUrls: imageUrls.slice(0, 3),
    timeline: [initialTimelineEntry],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const historyEntry = {
    historyId,
    complaintId,
    previousStatus: 'None',
    newStatus: 'Submitted',
    remarks: 'Citizen water observation submitted.',
    updatedBy: complaint.citizenName,
    updatedByUid: citizenUid,
    timestamp: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'complaints', complaintId), complaint);
  batch.set(doc(db, 'public_complaint_tracking', complaintId), publicTracking);
  batch.set(doc(db, 'complaint_history', historyId), historyEntry);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `complaints/${complaintId}`);
  }

  saveRecentReceipt({
    complaintId,
    last4,
    category: input.category,
    ward: input.ward,
    landmark: complaint.landmark,
    photoCount: complaint.imageUrls.length,
    status: 'Submitted',
    createdAtIso: nowIso,
  });

  return complaint;
}

export async function lookupPublicComplaint(
  complaintIdInput: string,
  last4Input: string
): Promise<{ status: 'ok'; record: PublicComplaintTracking } | { status: 'not_found' } | { status: 'mismatch' }> {
  const complaintId = complaintIdInput.trim().toUpperCase();
  const last4 = last4Input.replace(/\D/g, '').slice(-4);
  if (!complaintId || last4.length !== 4) {
    return { status: 'not_found' };
  }

  try {
    const snap = await getDoc(doc(db, 'public_complaint_tracking', complaintId));
    if (!snap.exists()) {
      return { status: 'not_found' };
    }
    const data = snap.data() as PublicComplaintTracking;
    if (data.verificationLast4 !== last4) {
      return { status: 'mismatch' };
    }
    return { status: 'ok', record: data };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `public_complaint_tracking/${complaintId}`);
  }
}

export async function fetchMyComplaints(citizenUid: string): Promise<ComplaintRecord[]> {
  try {
    const q = query(
      collection(db, 'complaints'),
      where('citizenId', '==', citizenUid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ComplaintRecord)
      .sort((a, b) => (b.observationDate || '').localeCompare(a.observationDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'complaints');
  }
}

export async function fetchAllComplaintsForEngineer(): Promise<ComplaintRecord[]> {
  try {
    const q = query(collection(db, 'complaints'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ComplaintRecord)
      .sort((a, b) => (b.observationDate || '').localeCompare(a.observationDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'complaints');
  }
}

export async function updateComplaintStatus(params: {
  complaint: ComplaintRecord;
  newStatus: ComplaintStatus;
  assignedEngineer: string;
  engineerRemarks: string;
  correctiveAction: string;
  actorName: string;
  actorUid: string;
}): Promise<void> {
  const { complaint, newStatus, assignedEngineer, engineerRemarks, correctiveAction, actorName, actorUid } = params;
  const trackingRef = doc(db, 'public_complaint_tracking', complaint.complaintId);
  const trackingSnap = await getDoc(trackingRef);
  const existingTimeline: TimelineEntry[] = trackingSnap.exists()
    ? ((trackingSnap.data()?.timeline as TimelineEntry[]) || [])
    : [];

  const nextEntry: TimelineEntry = {
    status: newStatus,
    remarks: engineerRemarks.trim() || `Status updated to ${newStatus}.`,
    updatedBy: actorName.trim() || 'Water Supply Engineer',
    timestampIso: new Date().toISOString(),
  };

  const historyId = `HIST-${complaint.complaintId}-${existingTimeline.length + 1}`;

  const batch = writeBatch(db);
  batch.update(doc(db, 'complaints', complaint.complaintId), {
    status: newStatus,
    assignedEngineer: assignedEngineer.trim().slice(0, 120),
    engineerRemarks: engineerRemarks.trim().slice(0, 1500),
    correctiveAction: correctiveAction.trim().slice(0, 1500),
    updatedAt: serverTimestamp(),
  });
  batch.update(trackingRef, {
    status: newStatus,
    assignedEngineer: assignedEngineer.trim().slice(0, 120),
    engineerRemarks: engineerRemarks.trim().slice(0, 1500),
    correctiveAction: correctiveAction.trim().slice(0, 1500),
    timeline: [...existingTimeline, nextEntry].slice(-25),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'complaint_history', historyId), {
    historyId,
    complaintId: complaint.complaintId,
    previousStatus: complaint.status,
    newStatus,
    remarks: nextEntry.remarks.slice(0, 1000),
    updatedBy: nextEntry.updatedBy.slice(0, 100),
    updatedByUid: actorUid,
    timestamp: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.complaintId}`);
  }
}

export async function fetchAwarenessArticles(): Promise<AwarenessArticle[]> {
  try {
    const snap = await getDocs(query(collection(db, 'awareness_articles'), limit(30)));
    if (snap.empty) {
      return DEFAULT_AWARENESS_ARTICLES;
    }
    const stored = snap.docs.map((d) => d.data() as AwarenessArticle);
    const byId = new Map<string, AwarenessArticle>();
    for (const art of DEFAULT_AWARENESS_ARTICLES) {
      byId.set(art.articleId, art);
    }
    for (const art of stored) {
      byId.set(art.articleId, { ...byId.get(art.articleId), ...art });
    }
    return Array.from(byId.values());
  } catch {
    return DEFAULT_AWARENESS_ARTICLES;
  }
}

export async function saveAwarenessArticle(article: AwarenessArticle): Promise<void> {
  try {
    await setDoc(doc(db, 'awareness_articles', article.articleId), article, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `awareness_articles/${article.articleId}`);
  }
}
