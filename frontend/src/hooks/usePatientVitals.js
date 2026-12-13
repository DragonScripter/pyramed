import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';

const usePatientVitals = (activePatientId) => {
	const [latestVital, setLatestVital] = useState({
		patientId: activePatientId,
		payload: null,
	});

	useEffect(() => {
		if (!activePatientId) {
			return undefined;
		}

		let isActive = true;
		let receivedRealtimeUpdate = false;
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
				(payload) => {
					receivedRealtimeUpdate = true;
					setLatestVital({ patientId: activePatientId, payload });
				}
			)
			.subscribe((status, error) => {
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
				if (isActive && !receivedRealtimeUpdate && data) {
					setLatestVital({ patientId: activePatientId, payload: data });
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

	return latestVital.patientId === activePatientId
		? latestVital.payload
		: null;
};

export default usePatientVitals;
