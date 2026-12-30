export const WARDS = ['Ward 1', 'Ward 2', 'Ward 3', 'Ward 4', 'Ward 5', 'Other'] as const;
export type Ward = (typeof WARDS)[number];

export const ISSUE_CATEGORIES = [
  'Muddy or cloudy water',
  'Unusual colour',
  'Unusual smell',
  'Unusual taste',
  'Visible particles',
  'Pipeline leakage',
  'Irregular water supply',
  'Low water pressure',
  'Other',
] as const;
export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export const COMPLAINT_STATUSES = [
  'Submitted',
  'Acknowledged',
  'In Progress',
  'Referred for Laboratory Testing',
  'Resolved',
  'Closed',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'] as const;
export const ALLOWED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
export const MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024; // Accept up to 12 MB raw camera photos and compress cleanly
export const MAX_PHOTOS_PER_REPORT = 3;

export type UserRole = 'citizen' | 'engineer' | 'pdo' | 'admin';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  mobile: string;
  locality: string;
  role: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TimelineEntry {
  status: ComplaintStatus;
  remarks: string;
  updatedBy: string;
  timestampIso: string;
}

export type StorageProvider = 'firebase-storage' | 'vercel-blob' | 'cloudinary' | 'firestore-media';

export interface CompressedPhoto {
  id: string;
  file: File;
  blob: Blob;
  dataUrl: string;
  fileName: string;
  mimeType: string;
  originalSize: number;
  compressedSize: number;
  width: number;
  height: number;
  reductionPercent: number;
  uploadStatus: 'ready' | 'uploading' | 'uploaded' | 'error';
  uploadProgress: number;
  uploadedUrl?: string;
  provider?: StorageProvider;
  errorMessage?: string;
}

export interface ComplaintRecord {
  complaintId: string;
  citizenId: string;
  citizenName: string;
  mobile: string;
  ward: Ward;
  locality: string;
  category: IssueCategory;
  description: string;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
  imageUrls: string[];
  imageStorageProviders?: string[];
  observationDate: string;
  continuingIssue: boolean;
  status: ComplaintStatus;
  assignedEngineer: string;
  engineerRemarks: string;
  correctiveAction: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicComplaintTracking {
  complaintId: string;
  ward: string;
  locality: string;
  landmark: string;
  category: string;
  observationDate: string;
  continuingIssue: boolean;
  status: ComplaintStatus;
  assignedEngineer: string;
  engineerRemarks: string;
  correctiveAction: string;
  verificationLast4: string;
  imageUrls: string[];
  timeline: TimelineEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AwarenessArticle {
  articleId: string;
  title: string;
  titleKn: string;
  category: string;
  content: string;
  contentKn: string;
  sourceName: string;
  sourceUrl: string;
  lastReviewedAt: string;
  approvedByPhed: boolean;
  imageUrl?: string;
}

export interface ComplaintInput {
  citizenName: string;
  mobile: string;
  ward: Ward;
  locality: string;
  category: IssueCategory;
  description: string;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
  observationDate: string;
  continuingIssue: boolean;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function sanitizeMobile(value: string): string {
  return value.replace(/[^0-9+]/g, '').slice(0, 15);
}

export function extractLast4Digits(mobile: string): string {
  return mobile.replace(/\D/g, '').slice(-4).padStart(4, '0');
}

export function getStatusStyle(status: ComplaintStatus): {
  bg: string;
  border: string;
  text: string;
} {
  switch (status) {
    case 'Submitted':
      return { bg: 'bg-sky-50', border: 'border-sky-200', text: 'text-sky-800' };
    case 'Acknowledged':
      return { bg: 'bg-indigo-50', border: 'border-indigo-200', text: 'text-indigo-800' };
    case 'In Progress':
      return { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-800' };
    case 'Referred for Laboratory Testing':
      return { bg: 'bg-violet-50', border: 'border-violet-200', text: 'text-violet-800' };
    case 'Resolved':
      return { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-800' };
    case 'Closed':
      return { bg: 'bg-slate-100', border: 'border-slate-300', text: 'text-slate-700' };
  }
}

export function validateComplaintInput(input: ComplaintInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.citizenName.trim();
  if (name.length < 2 || name.length > 100) {
    errors.citizenName = 'Please enter your full name (2 to 100 characters).';
  }
  const digits = input.mobile.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) {
    errors.mobile = 'Please enter a valid 10-digit mobile number.';
  }
  if (!WARDS.includes(input.ward)) {
    errors.ward = 'Please select a valid ward.';
  }
  if (input.locality.trim().length > 120) {
    errors.locality = 'Locality name must be under 120 characters.';
  }
  if (input.landmark.trim().length < 3 || input.landmark.trim().length > 200) {
    errors.landmark = 'Please enter the nearest landmark, street, or tap stand (3 to 200 characters).';
  }
  if (input.description.trim().length < 10 || input.description.trim().length > 2000) {
    errors.description = 'Please describe the water observation in at least 10 characters.';
  }
  if (input.latitude !== null && (Number.isNaN(input.latitude) || input.latitude < -90 || input.latitude > 90)) {
    errors.coordinates = 'Coordinates must be valid latitude (-90 to 90) and longitude (-180 to 180).';
  }
  if (input.longitude !== null && (Number.isNaN(input.longitude) || input.longitude < -180 || input.longitude > 180)) {
    errors.coordinates = 'Coordinates must be valid latitude (-90 to 90) and longitude (-180 to 180).';
  }
  return errors;
}

export function generateComplaintId(ward: string): string {
  const year = new Date().getFullYear();
  const wardCode = ward.replace(/\s+/g, '').replace('Ward', 'W').toUpperCase();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `AQ-${year}-${wardCode}-${stamp}${rand}`;
}
