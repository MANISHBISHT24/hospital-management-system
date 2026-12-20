import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import { api } from '../services/api';
import { computeAdminKpis } from '../../shared/validation';

const HospitalContext = createContext(null);

export function HospitalProvider({ children }) {
  const [authUser, setAuthUser] = useState(
    () => api.getStoredSession()?.user || null
  );
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(
    () => Boolean(api.getStoredSession()?.user)
  );
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('pulsecare_theme') || 'dark';
  });
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Auto-logout on 401 responses
  useEffect(() => {
    api.setOnUnauthorized(() => {
      setAuthUser(null);
      setData(null);
      setLoading(false);
    });
    return () => api.setOnUnauthorized(null);
  }, []);

  const loadData = useCallback(async () => {
    if (!authUser) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await api.getData();
      setData(result);
    } catch (err) {
      console.error('Error loading HMS data:', err);
      if (err?.status !== 401) {
        addToast(err?.message || 'Error loading records', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [authUser, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('pulsecare_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Auth: Login & Logout
  const login = async (email, password) => {
    const { user } = await api.login(email, password);
    setAuthUser(user);
    addToast(`Signed in as ${user.name}`, 'success');
    return user;
  };

  const logout = () => {
    api.logout();
    setAuthUser(null);
    setData(null);
    addToast('Logged out successfully', 'info');
  };

  const currentRole = authUser?.role || null;

  // Resolve full active persona record for portals
  const getCurrentUser = () => {
    if (!authUser) return null;
    if (!data) return authUser;
    if (authUser.role === 'doctor') {
      return (
        data.doctors?.find((d) => d.id === authUser.linkedId) ||
        data.doctors?.[0] ||
        authUser
      );
    }
    if (authUser.role === 'patient') {
      return (
        data.patients?.find((p) => p.id === authUser.linkedId) ||
        data.patients?.[0] ||
        authUser
      );
    }
    return authUser;
  };

  const refreshAuditIfAdmin = useCallback(async () => {
    if (authUser?.role !== 'admin') return;
    try {
      const latest = await api.getData();
      setData(latest);
    } catch {
      // ignore background refresh error
    }
  }, [authUser?.role]);

  // Action: Book Appointment
  const bookAppointment = async (appointmentData) => {
    try {
      const newApt = await api.bookAppointment(appointmentData);
      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.appointments.some((a) => a.id === newApt.id);
        const updatedApts = exists
          ? prev.appointments
          : [newApt, ...prev.appointments];
        return {
          ...prev,
          appointments: updatedApts,
          activities: [
            {
              id: `act-${Date.now()}`,
              time: 'Just now',
              title: 'New Appointment Booked',
              desc: `${newApt.patientName} scheduled with ${newApt.doctorName}. Token: ${newApt.tokenNumber}`,
              type: 'appointment',
            },
            ...(prev.activities || []),
          ],
        };
      });
      addToast(
        `Appointment scheduled! Token: ${newApt.tokenNumber}`,
        'success'
      );
      return newApt;
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to book appointment', 'error');
      throw err;
    }
  };

  // Action: Update Appointment Status (Check-In / Cancel)
  const updateAppointmentStatus = async (id, status) => {
    try {
      const updated = await api.updateAppointmentStatus(id, status);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          appointments: prev.appointments.map((a) =>
            a.id === id ? updated : a
          ),
        };
      });
      addToast(`Appointment marked as ${updated.status}`, 'success');
      return updated;
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to update appointment', 'error');
      throw err;
    }
  };

  // Action: Save Prescription
  const savePrescription = async (prescriptionData) => {
    try {
      const newRx = await api.savePrescription(prescriptionData);
      setData((prev) => {
        if (!prev) return prev;
        const nowIso = new Date().toISOString();
        const updatedApts = newRx.appointmentId
          ? prev.appointments.map((a) =>
              a.id === newRx.appointmentId
                ? { ...a, status: 'Completed', completedAt: nowIso }
                : a
            )
          : prev.appointments;
        return {
          ...prev,
          prescriptions: [newRx, ...(prev.prescriptions || [])],
          appointments: updatedApts,
        };
      });
      if (newRx.allergyWarnings?.length > 0) {
        addToast(
          'Prescription issued with acknowledged allergy risk warning.',
          'info'
        );
      } else {
        addToast('Prescription saved and sent to patient records!', 'success');
      }
      return newRx;
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to save prescription', 'error');
      throw err;
    }
  };

  // Action: Add & Update Doctor (Hospital Admin)
  const addDoctor = async (doctorData) => {
    try {
      const newDoc = await api.addDoctor(doctorData);
      setData((prev) =>
        prev
          ? {
              ...prev,
              doctors: [...prev.doctors, newDoc],
            }
          : prev
      );
      addToast(`${newDoc.name} successfully registered`, 'success');
      await refreshAuditIfAdmin();
      return newDoc;
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to add doctor', 'error');
      throw err;
    }
  };

  const updateDoctor = async (doctorId, doctorData) => {
    try {
      const updatedDoc = await api.updateDoctor(doctorId, doctorData);
      setData((prev) =>
        prev
          ? {
              ...prev,
              doctors: prev.doctors.map((d) =>
                d.id === doctorId ? updatedDoc : d
              ),
            }
          : prev
      );
      addToast(`${updatedDoc.name} updated successfully`, 'success');
      await refreshAuditIfAdmin();
      return updatedDoc;
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to update doctor', 'error');
      throw err;
    }
  };

  // Action: Create & Update User (Hospital Admin)
  const createUser = async (userData) => {
    try {
      const newUser = await api.createUser(userData);
      addToast(`User account created for ${newUser.name}`, 'success');
      await refreshAuditIfAdmin();
      return newUser;
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to create user', 'error');
      throw err;
    }
  };

  const updateUser = async (userId, userData) => {
    try {
      const updated = await api.updateUser(userId, userData);
      addToast(`User account updated for ${updated.name}`, 'success');
      await refreshAuditIfAdmin();
      return updated;
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to update user', 'error');
      throw err;
    }
  };

  // Action: Register Patient (Receptionist)
  const registerPatient = async (patientData) => {
    try {
      const newPat = await api.registerPatient(patientData);
      setData((prev) =>
        prev
          ? {
              ...prev,
              patients: [newPat, ...prev.patients],
            }
          : prev
      );
      addToast(`Patient ${newPat.name} registered successfully!`, 'success');
      return newPat;
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to register patient', 'error');
      throw err;
    }
  };

  // Action: Update Bed Status
  const updateBedStatus = async (bedId, params) => {
    try {
      const updatedBed = await api.updateBedStatus(bedId, params);
      setData((prev) => {
        if (!prev) return prev;
        const newBeds = prev.beds.map((b) =>
          b.id === bedId ? updatedBed : b
        );
        let newPatients = [...prev.patients];
        if (updatedBed.status === 'Occupied' && updatedBed.patientId) {
          newPatients = newPatients.map((p) =>
            p.id === updatedBed.patientId
              ? { ...p, admitted: true, admittedWard: updatedBed.bedNumber }
              : p
          );
        } else {
          newPatients = newPatients.map((p) =>
            p.admittedWard === updatedBed.bedNumber
              ? { ...p, admitted: false, admittedWard: null }
              : p
          );
        }
        const nextState = {
          ...prev,
          beds: newBeds,
          patients: newPatients,
        };
        if (authUser?.role === 'admin') {
          nextState.kpis = computeAdminKpis(nextState);
        }
        return nextState;
      });
      addToast(
        `Bed ${updatedBed.bedNumber} updated to ${updatedBed.status}`,
        'success'
      );
      await refreshAuditIfAdmin();
      return updatedBed;
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to update bed status', 'error');
      throw err;
    }
  };

  // Action: Create & Pay Bill
  const createBill = async (billData) => {
    try {
      const newBill = await api.createBill(billData);
      setData((prev) =>
        prev
          ? {
              ...prev,
              bills: [newBill, ...(prev.bills || [])],
            }
          : prev
      );
      addToast(`Invoice ${newBill.invoiceNo} generated!`, 'success');
      return newBill;
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to generate invoice', 'error');
      throw err;
    }
  };

  const payBill = async (billId, paymentMethod) => {
    try {
      const updatedBill = await api.payBill(billId, paymentMethod);
      setData((prev) =>
        prev
          ? {
              ...prev,
              bills: prev.bills.map((b) =>
                b.id === billId ? updatedBill : b
              ),
            }
          : prev
      );
      addToast(
        `Payment received for invoice ${updatedBill.invoiceNo}!`,
        'success'
      );
      return updatedBill;
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to process payment', 'error');
      throw err;
    }
  };

  // Action: Reset Data (Hospital Admin)
  const resetData = async () => {
    try {
      const freshData = await api.resetData();
      setData(freshData);
      addToast('All demo records reset to default hospital state', 'info');
    } catch (err) {
      console.error(err);
      addToast(err?.message || 'Failed to reset data', 'error');
    }
  };

  const currentUser = getCurrentUser();

  const value = {
    authUser,
    login,
    logout,
    data,
    loading,
    currentRole,
    currentUser,
    theme,
    toggleTheme,
    toasts,
    addToast,
    removeToast,
    bookAppointment,
    updateAppointmentStatus,
    savePrescription,
    addDoctor,
    updateDoctor,
    createUser,
    updateUser,
    registerPatient,
    updateBedStatus,
    createBill,
    payBill,
    resetData,
    refreshData: loadData,
  };

  return (
    <HospitalContext.Provider value={value}>
      {children}
    </HospitalContext.Provider>
  );
}

export function useHospital() {
  const context = useContext(HospitalContext);
  if (!context) {
    throw new Error('useHospital must be used within a HospitalProvider');
  }
  return context;
}
