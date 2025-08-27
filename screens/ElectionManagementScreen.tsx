import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  Button,
  StyleSheet,
  Alert,
  Platform,
  ScrollView,
  TouchableOpacity,
  RefreshControl, 
} from 'react-native';
import { supabase } from '../lib/supabase';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Picker } from '@react-native-picker/picker';


interface Candidato {
  id: number;
  username: string;
  role: string;
}

interface Eleccion {
  id: number;
  nombre: string;
  descripcion: string;
  tipo_representacion: 'facultad' | 'semestre' | 'comite';
  fecha_inicio: string;
  fecha_fin: string;
  estado: 'activa' | 'finalizada' | 'programada'; 
  createdat: string;
  updatedat: string;
}

interface Resultado {
  nombre: string;
  votos: number;
}

export default function ElectionManagementScreen() {
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [tipoRepresentacion, setTipoRepresentacion] = useState<'facultad' | 'semestre' | 'comite'>('facultad');
  const [fechaInicio, setFechaInicio] = useState<Date | null>(null);
  const [fechaFin, setFechaFin] = useState<Date | null>(null);
  const [showDatePickerInicio, setShowDatePickerInicio] = useState(false);
  const [showDatePickerFin, setShowDatePickerFin] = useState(false);
  const [candidatos, setCandidatos] = useState<Candidato[]>([]);
  const [seleccionados, setSeleccionados] = useState<number[]>([]);
  const [elecciones, setElecciones] = useState<Eleccion[]>([]);
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false); 
  const [editingElection, setEditingElection] = useState<Eleccion | null>(null);

  useEffect(() => {
    cargarDatosIniciales();
  }, []);

  const cargarDatosIniciales = async () => {
    setLoading(true);
    try {
      await Promise.all([cargarCandidatos(), cargarElecciones()]);
    } catch (error) {
      Alert.alert('Error', 'No se pudieron cargar los datos iniciales');
      console.error('Error loading initial data:', error);
    } finally {
      setLoading(false);
    }
  };

 
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await cargarDatosIniciales();
    setRefreshing(false);
  }, []);

  const cargarCandidatos = async () => {
    const { data, error } = await supabase
      .from('users')
      .select('id, username, role')
      .eq('role', 'CANDIDATO');
    if (error) {
      console.error('Error loading candidates:', error);
      throw error;
    }
    setCandidatos(data || []);
  };

  const cargarElecciones = async () => {
    const { data, error } = await supabase
      .from('eleccions')
      .select('*')
      .order('createdat', { ascending: false });
    if (error) {
      console.error('Error loading elections:', error);
      throw error;
    }
    setElecciones(data || []);
  };

  const toggleCandidato = (id: number) => {
    setSeleccionados(prev =>
      prev.includes(id) ? prev.filter(cid => cid !== id) : [...prev, id]
    );
  };

  const handleDateChangeInicio = (_: any, selectedDate?: Date) => {
    setShowDatePickerInicio(false);
    if (selectedDate) {
      setFechaInicio(selectedDate);
     
      if (fechaFin && selectedDate > fechaFin) {
        setFechaFin(selectedDate);
      }
    }
  };

  const handleDateChangeFin = (_: any, selectedDate?: Date) => {
    setShowDatePickerFin(false);
    if (!selectedDate) return;
    if (fechaInicio && selectedDate < fechaInicio) {
      Alert.alert('Error', 'La fecha de fin no puede ser anterior a la de inicio.');
      setFechaFin(fechaInicio); 
      return;
    }
    setFechaFin(selectedDate);
  };

  const crearEleccion = async () => {
    if (!nombre || !descripcion || seleccionados.length === 0 || !fechaInicio || !fechaFin) {
      Alert.alert('Error', 'Todos los campos son obligatorios y debe seleccionar al menos un candidato.');
      return;
    }

    setLoading(true);
    try {
      if (editingElection) {
        
        const { data: updatedEleccion, error: updateError } = await supabase
          .from('eleccions')
          .update({
            nombre,
            descripcion,
            tipo_representacion: tipoRepresentacion,
            fecha_inicio: fechaInicio.toISOString(), 
            fecha_fin: fechaFin.toISOString(),     
            
          })
          .eq('id', editingElection.id)
          .select()
          .single();

        if (updateError || !updatedEleccion) throw updateError;

        
        const { error: deleteCandidaturasError } = await supabase
          .from('candidaturas')
          .delete()
          .eq('eleccionid', editingElection.id);

        if (deleteCandidaturasError) throw deleteCandidaturasError;

        const { error: insertCandidaturasError } = await supabase
          .from('candidaturas')
          .insert(seleccionados.map(id => ({
            userid: id,
            eleccionid: editingElection.id,
            propuesta: '', 
          })));

        if (insertCandidaturasError) throw insertCandidaturasError;

        Alert.alert('Éxito', 'Elección actualizada correctamente.');

      } else {
        
        const { data: newEleccion, error: createError } = await supabase
          .from('eleccions')
          .insert([{
            nombre,
            descripcion,
            tipo_representacion: tipoRepresentacion,
            fecha_inicio: fechaInicio.toISOString(), 
            fecha_fin: fechaFin.toISOString(),     
            estado: 'programada', 
          }])
          .select()
          .single();

        if (createError || !newEleccion) throw createError;

        const { error: errorCandidaturas } = await supabase
          .from('candidaturas')
          .insert(seleccionados.map(id => ({
            userid: id,
            eleccionid: newEleccion.id,
            propuesta: '',
          })));

        if (errorCandidaturas) throw errorCandidaturas;

        Alert.alert('Éxito', 'Elección creada correctamente.');
      }

      resetForm();
      await cargarElecciones(); 
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Error al procesar la elección.');
      console.error('Error in crearEleccion:', error);
    } finally {
      setLoading(false);
    }
  };

  const verResultados = async (eleccionId: number) => {
    setLoading(true);
    try {
      const { data: votos, error: errorVotos } = await supabase
        .from('votos')
        .select('candidaturaid')
        .eq('eleccionid', eleccionId);

      if (errorVotos) throw errorVotos;

      const conteo: { [key: number]: number } = {};
      votos?.forEach(v => {
        conteo[v.candidaturaid] = (conteo[v.candidaturaid] || 0) + 1;
      });

      
      const { data: candidaturas, error: errorCandidaturas } = await supabase
        .from('candidaturas')
        .select('id, users(username)') 
        .eq('eleccionid', eleccionId);

      if (errorCandidaturas) throw errorCandidaturas;

      const resultadosFinales = candidaturas?.map(c => ({
        nombre: (c.users as { username: string } | null)?.username || 'Desconocido', 
        votos: conteo[c.id] || 0,
      })) || [];

      setResultados(resultadosFinales.sort((a, b) => b.votos - a.votos)); 
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No se pudieron cargar los resultados.');
      console.error('Error verResultados:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleEditElection = async (election: Eleccion) => {
    setEditingElection(election);
    setNombre(election.nombre);
    setDescripcion(election.descripcion);
    setTipoRepresentacion(election.tipo_representacion);
    setFechaInicio(new Date(election.fecha_inicio));
    setFechaFin(new Date(election.fecha_fin));

    
    try {
      const { data, error } = await supabase
        .from('candidaturas')
        .select('userid')
        .eq('eleccionid', election.id);

      if (error) throw error;
      setSeleccionados(data ? data.map(c => c.userid) : []);
    } catch (error) {
      console.error('Error loading candidatures for editing:', error);
      Alert.alert('Error', 'No se pudieron cargar los candidatos de la elección para editar.');
    }
    setResultados([]); 
  };

  const resetForm = () => {
    setNombre('');
    setDescripcion('');
    setTipoRepresentacion('facultad');
    setFechaInicio(null);
    setFechaFin(null);
    setSeleccionados([]);
    setResultados([]);
    setEditingElection(null); 
  };

  const formatDateTime = (dateValue: string | Date | null) => {
    if (!dateValue) return 'Sin fecha';
    const date = new Date(dateValue);
    if (isNaN(date.getTime())) return 'Fecha inválida';
    return date.toLocaleDateString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  };

  const showDatePicker = (type: 'inicio' | 'fin') => {
    type === 'inicio' ? setShowDatePickerInicio(true) : setShowDatePickerFin(true);
  };

  const getClientSideElectionStatus = (election: Eleccion): 'activa' | 'finalizada' | 'programada' => {
    const now = new Date();
    const startDate = new Date(election.fecha_inicio);
    const endDate = new Date(election.fecha_fin);

    if (now < startDate) {
      return 'programada';
    } else if (now >= startDate && now <= endDate) {
      return 'activa';
    } else {
      return 'finalizada';
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <Text style={styles.title}>
        {editingElection ? '✏️ Editar Elección' : '🗳️ Crear Nueva Elección'}
      </Text>

      <TextInput
        placeholder="Nombre de la elección"
        value={nombre}
        onChangeText={setNombre}
        style={styles.input}
      />

      <TextInput
        placeholder="Descripción"
        value={descripcion}
        onChangeText={setDescripcion}
        style={styles.input}
        multiline
        numberOfLines={3} 
      />

      <Text style={styles.label}>Tipo de representación:</Text>
      <View style={styles.pickerContainer}>
        <Picker
          selectedValue={tipoRepresentacion}
          onValueChange={(val) => setTipoRepresentacion(val)}
          style={styles.picker}
          itemStyle={Platform.OS === 'ios' ? styles.pickerItem : undefined} 
        >
          <Picker.Item label="Facultad" value="facultad" />
          <Picker.Item label="Semestre" value="semestre" />
          <Picker.Item label="Comité" value="comite" />
        </Picker>
      </View>

      <Text style={styles.label}>Fecha de inicio:</Text>
      {Platform.OS === 'web' ? (
        <input
          type="datetime-local"
          value={fechaInicio ? fechaInicio.toISOString().slice(0, 16) : ''}
          onChange={e => setFechaInicio(new Date(e.target.value))}
          style={{ ...styles.input, height: 'auto', padding: 0 }} 
        />
      ) : (
        <>
          <TouchableOpacity onPress={() => showDatePicker('inicio')} style={styles.dateButton}>
            <Text style={styles.dateText}>
              {formatDateTime(fechaInicio)}
            </Text>
          </TouchableOpacity>

          {showDatePickerInicio && (
            <DateTimePicker
              value={fechaInicio || new Date()}
              mode="datetime"
              onChange={handleDateChangeInicio}
              minimumDate={new Date()} 
            />
          )}
        </>
      )}

      <Text style={styles.label}>Fecha de fin:</Text>
      {Platform.OS === 'web' ? (
        <input
          type="datetime-local"
          value={fechaFin ? fechaFin.toISOString().slice(0, 16) : ''}
          onChange={e => setFechaFin(new Date(e.target.value))}
          style={{ ...styles.input, height: 'auto', padding: 0 }} 
        />
      ) : (
        <>
          <TouchableOpacity onPress={() => showDatePicker('fin')} style={styles.dateButton}>
            <Text style={styles.dateText}>
              {formatDateTime(fechaFin)}
            </Text>
          </TouchableOpacity>
          {showDatePickerFin && (
            <DateTimePicker
              value={fechaFin || new Date()}
              mode="datetime"
              onChange={handleDateChangeFin}
              minimumDate={fechaInicio || new Date()} 
            />
          )}
        </>
      )}

      <Text style={styles.label}>Seleccione candidatos:</Text>
      {candidatos.length === 0 ? (
        <Text style={styles.noCandidatosText}>No hay candidatos disponibles. Asegúrese de que haya usuarios con el rol 'CANDIDATO'.</Text>
      ) : (
        candidatos.map(c => (
          <TouchableOpacity
            key={c.id}
            onPress={() => toggleCandidato(c.id)}
            style={[
              styles.candidato,
              seleccionados.includes(c.id) && styles.candidatoSeleccionado,
            ]}
          >
            <Text style={styles.candidatoText}>{c.username}</Text>
          </TouchableOpacity>
        ))
      )}

      <View style={{ marginTop: 20 }}>
        <Button
          title={loading ? (editingElection ? 'Actualizando...' : 'Creando...') : (editingElection ? 'Actualizar Elección' : 'Crear Elección')}
          onPress={crearEleccion}
          disabled={loading}
          color="#22c55e" 
        />
        {editingElection && (
          <View style={{ marginTop: 10 }}>
            <Button title="Cancelar Edición" onPress={resetForm} color="#ef4444" />
          </View>
        )}
      </View>

      <Text style={[styles.title, { marginTop: 40 }]}>📊 Elecciones existentes</Text>
      {elecciones.length === 0 ? (
        <Text style={styles.noElectionsText}>No hay elecciones creadas aún.</Text>
      ) : (
        elecciones.map(e => {
          const clientStatus = getClientSideElectionStatus(e); 
          const displayStatus = clientStatus === e.estado ? e.estado : `${e.estado} (App: ${clientStatus})`; 
          const statusColor =
            clientStatus === 'activa' ? '#10b981' :
            clientStatus === 'finalizada' ? '#dc2626' :
            '#f59e0b'; 

          return (
            <View key={e.id} style={styles.eleccionContainer}>
              <Text style={styles.eleccionNombre}>{e.nombre}</Text>
              <Text style={styles.eleccionDescripcion}>{e.descripcion}</Text>
              <Text style={styles.eleccionFechas}>
                Inicio: {formatDateTime(e.fecha_inicio)} {'\n'}Fin: {formatDateTime(e.fecha_fin)}
              </Text>
              <Text style={[styles.eleccionStatus, { color: statusColor }]}>
                Estado: **{clientStatus.toUpperCase()}**
                {}
                {}
              </Text>
              <View style={styles.electionActions}>
                <Button title="Ver Resultados" onPress={() => verResultados(e.id)} disabled={loading} color="#0ea5e9" />
                <View style={{ marginLeft: 10 }}>
                  <Button title="Editar" onPress={() => handleEditElection(e)} disabled={loading || clientStatus === 'finalizada'} color="#2563eb" />
                </View>
              </View>
            </View>
          );
        })
      )}


      {resultados.length > 0 && (
        <>
          <Text style={[styles.title, { marginTop: 30 }]}>🧮 Resultados</Text>
          {resultados.map((r, i) => (
            <Text key={i} style={styles.resultadoText}>
              {r.nombre}: {r.votos} votos
            </Text>
          ))}
          <Button title="Ocultar Resultados" onPress={() => setResultados([])} color="#ef4444" />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: '#f8fafc',
    flexGrow: 1, 
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1e3a8a',
    marginBottom: 20,
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 14,
    marginBottom: 16,
    backgroundColor: '#fff',
    fontSize: 16,
    color: '#334155',
  },
  label: {
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 8,
    fontSize: 16,
  },
  pickerContainer: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    marginBottom: 16,
    backgroundColor: '#ffffff',
    overflow: 'hidden', 
  },
  picker: {
    height: 50,
    width: '100%',
  },
  pickerItem: { 
    fontSize: 16,
  },
  dateButton: {
    padding: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    backgroundColor: '#ffffff',
    marginBottom: 12,
    alignItems: 'center', 
  },
  dateText: {
    fontSize: 16,
    color: '#334155',
    fontWeight: '500',
  },
  candidato: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    marginBottom: 10,
    backgroundColor: '#fff',
    flexDirection: 'row', 
    alignItems: 'center',
  },
  candidatoSeleccionado: {
    backgroundColor: '#d1fae5', 
    borderColor: '#10b981', 
  },
  candidatoText: {
    fontSize: 16,
    color: '#334155',
  },
  noCandidatosText: {
    color: '#ef4444',
    marginBottom: 16,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  eleccionContainer: {
    marginTop: 20,
    backgroundColor: '#fff',
    padding: 18,
    borderRadius: 10,
    borderColor: '#e2e8f0', 
    borderWidth: 1,
    shadowColor: '#000', 
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 3.84,
    elevation: 3,
  },
  eleccionNombre: {
    fontWeight: 'bold',
    fontSize: 20,
    color: '#1e3a8a',
    marginBottom: 5,
  },
  eleccionDescripcion: {
    fontSize: 15,
    color: '#475569',
    marginBottom: 10,
  },
  eleccionFechas: {
    color: '#64748b',
    marginBottom: 6,
    fontSize: 14,
    lineHeight: 20,
  },
  eleccionStatus: {
    fontWeight: 'bold',
    fontSize: 16,
    marginTop: 5,
  },
  electionActions: {
    flexDirection: 'row',
    marginTop: 15,
    justifyContent: 'flex-start',
    gap: 10, 
  },
  resultadoText: {
    fontSize: 17,
    marginBottom: 8,
    color: '#1e293b',
    backgroundColor: '#e0f2fe', 
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#90cdf4',
  },
  noElectionsText: {
    color: '#64748b',
    textAlign: 'center',
    marginTop: 20,
    fontStyle: 'italic',
  },
});