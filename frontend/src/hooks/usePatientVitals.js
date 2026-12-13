import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';

const emptyState = (patientId) => ({
	patientId,
	payload: null,
	status: patientId ? 'connecting' : 'idle',
	error: null,
});

const usePatientVitals = (activePatientId) => {
	const [latestVital, setLatestVital] = useState(() => emptyState(activePatientId));

	useEffect(() => {
		if (!activePatientId) {
			return undefined;
		}

		let isActive = true;
		let receivedRealtimeUpdate = false;


		const updateVital = (changes) => {
			if (!isActive) return;
			setLatestVital((current) => ({
				...(current.patientId === activePatientId
					? current
					: emptyState(activePatientId)),
				...changes,
			}));
		};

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
				(change) => {
					receivedRealtimeUpdate = true;

					updateVital({ payload: change.new });
				}
			)
			.subscribe((status, error) => {
				const nextStatus = {
					SUBSCRIBED: 'connected',
					CHANNEL_ERROR: 'error',
					TIMED_OUT: 'error',
					CLOSED: 'disconnected',
				}[status];

				if (nextStatus) {
					updateVital({ status: nextStatus, error: error ?? null });
				}

				if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
					console.error('Supabase vitals subscription failed:', error ?? status);
				}
			});

		const loadLatestVital = async () => {
			try {
				const { data, error } = await supabase
					.from('vitals')
					.select('*')
					.eq('patient_id', activePatientId)
					.order('recorded_at', { ascending: false })
					.limit(1)
					.maybeSingle();

				if (error) {
					console.error('Could not load the latest patient vital:', error);
					return;
				}
				if (!receivedRealtimeUpdate && data) {
					updateVital({ payload: data });
				}
			} catch (error) {
				if (isActive) {
					console.error('Could not load the latest patient vital:', error);
				}
			}
		};

		void loadLatestVital();

		return () => {
			isActive = false;
			void supabase.removeChannel(channel);
		};
	}, [activePatientId]);

	const isCurrent = latestVital.patientId === activePatientId;
	const { payload, status, error } = isCurrent ? latestVital : emptyState(activePatientId);

	return { payload, status: activePatientId ? status : 'idle', error: activePatientId ? error : null };
};

export default usePatientVitals;