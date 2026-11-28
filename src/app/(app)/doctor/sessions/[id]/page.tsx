'use client';
import { useParams } from 'next/navigation';
import { SessionMonitor } from '@/features/sessions/session-monitor';
export default function Page() { const { id } = useParams<{ id: string }>(); return <SessionMonitor sessionId={id} scope="doctor" />; }
