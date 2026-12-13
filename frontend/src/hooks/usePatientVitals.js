import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';

const usePatientVitals = (activePatientId) => {
	const [latestVital, setLatestVital] = useState({
		patientId: activePatientId,
		payload: null,
		status: activePatientId ? 'connecting' : 'idle',
		error: null,
	});

	useEffect(() => {
		if (!activePatientId) {
			return undefined;
		}

		const channel = supabase
			.channel(`vitals-${activePatientId}`)
			.on(
				'postgres_changes',
				{
					event: 'INSERT',
					schema: 'public',
					table: 'vitals',
					filter: `patient_id=eq.${activePatientId}`,
				},
				(payload) =>
					setLatestVital((current) => ({
						...current,
						patientId: activePatientId,
						payload,
					}))
			)
			.subscribe((status, error) => {
				const nextStatus = {
					SUBSCRIBED: 'connected',
					CHANNEL_ERROR: 'error',
					TIMED_OUT: 'error',
					CLOSED: 'disconnected',
				}[status];

				if (nextStatus) {
					setLatestVital((current) => ({
						...current,
						patientId: activePatientId,
						status: nextStatus,
						error: error ?? null,
					}));
				}

				if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
					console.error('Supabase vitals subscription failed:', error ?? status);
				}
			});

		return () => {
			void supabase.removeChannel(channel);
		};
	}, [activePatientId]);

	return {
		payload: latestVital.patientId === activePatientId ? latestVital.payload : null,
		status: !activePatientId
			? 'idle'
			: latestVital.patientId === activePatientId
				? latestVital.status
				: 'connecting',
		error: latestVital.patientId === activePatientId ? latestVital.error : null,
	};
};

export default usePatientVitals;
