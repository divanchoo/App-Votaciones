import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  Button,
  Alert,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity, 
  LayoutAnimation, 
  Platform, 
  UIManager, 
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

if (Platform.OS === 'android') {
  if (UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
}


type Eleccion = {
  id: number;
  nombre: string;
  descripcion: string;
  estado: 'activa' | 'finalizada' | 'programada';
  fecha_inicio: string;
  fecha_fin: string;
  created_at?: string;
  updated_at?: string;
};

type Candidatura = {
  id: number;
  propuesta: string;
  users: {
    username: string;
  } | null;
};

export default function VoteScreen() {
  const [elecciones, setElecciones] = useState<Eleccion[]>([]);
  const [candidatos, setCandidatos] = useState<Candidatura[]>([]);
  const [eleccionSeleccionadaId, setEleccionSeleccionadaId] = useState<number | null>(null);
  const [usuarioId, setUsuarioId] = useState<string | number | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [checkingVote, setCheckingVote] = useState(false);
  const [hasVotedInSelectedElection, setHasVotedInSelectedElection] = useState(false);
  const [expandedElectionId, setExpandedElectionId] = useState<number | null>(null); 

 

  const calcularEstadoEleccion = useCallback((eleccion: Eleccion): Eleccion['estado'] => {
    const ahora = new Date();
    const inicio = new Date(eleccion.fecha_inicio);
    const fin = new Date(eleccion.fecha_fin);

    if (ahora < inicio) return 'programada';
    if (ahora >= inicio && ahora <= fin) return 'activa';
    return 'finalizada';
  }, []);

  const obtenerUsuario = useCallback(async () => {
    try {
      const usuario = await AsyncStorage.getItem('usuario');
      if (usuario) {
        const parsed = JSON.parse(usuario);
        setUsuarioId(parsed.id);
      } else {
        Alert.alert('Información', 'No se encontró información del usuario. Algunas funciones podrían estar limitadas.');
      }
    } catch (e: any) {
      Alert.alert('Error', `Error al obtener datos del usuario: ${e.message}`);
    }
  }, []);

  const cargarElecciones = useCallback(async () => {
    setLoadingInitial(true);
    try {
      const { data, error } = await supabase
        .from('eleccions')
        .select('id, nombre, descripcion, estado, fecha_inicio, fecha_fin')
        .order('fecha_inicio', { ascending: true });

      if (error) {
        throw error;
      }

      const eleccionesActualizadas = (data as Eleccion[]).map(e => ({
        ...e,
        estado: calcularEstadoEleccion(e),
      }));

      setElecciones(eleccionesActualizadas);

      if (eleccionesActualizadas.length > 0) {
        } else {
        setEleccionSeleccionadaId(null);
        setCandidatos([]);
      }

    } catch (error: any) {
      Alert.alert('Error de Carga', `Error cargando elecciones: ${error.message}`);
    } finally {
      setLoadingInitial(false);
    }
  }, [calcularEstadoEleccion]);

  const cargarCandidatos = useCallback(async (eleccionId: number) => {
    setLoadingCandidates(true);
    setCandidatos([]); 
    try {
      const { data, error } = await supabase
        .from('candidaturas')
        .select('id, propuesta, users(username)')
        .eq('eleccionid', eleccionId);

      if (error) {
        throw error;
      }

      setCandidatos(data as Candidatura[]);
    } catch (error: any) {
      Alert.alert('Error de Carga', `Error cargando candidatos: ${error.message}`);
      setCandidatos([]);
    } finally {
      setLoadingCandidates(false);
    }
  }, []);

  const checkIfUserHasVoted = useCallback(async (electionId: number, userId: string | number) => {
    setCheckingVote(true);
    try {
      const { data: votoExistente, error } = await supabase
        .from('votos')
        .select('id')
        .eq('userid', userId)
        .eq('eleccionid', electionId)
        .limit(1)
        .single();

      if (error && error.code !== 'PGRST116') { 
        throw error;
      }

      const voted = !!votoExistente;
      setHasVotedInSelectedElection(voted);
    } catch (error: any) {
      Alert.alert('Error de Verificación', `No se pudo verificar si ya votaste: ${error.message}.`);
      setHasVotedInSelectedElection(true);
    } finally {
      setCheckingVote(false);
    }
  }, []);

  
  useEffect(() => {
    const initScreen = async () => {
      setLoadingInitial(true);
      await obtenerUsuario();
      await cargarElecciones();
      setLoadingInitial(false);
    };
    initScreen();
  }, [obtenerUsuario, cargarElecciones]);

  
  useEffect(() => {
    if (eleccionSeleccionadaId !== null && usuarioId !== null) {
      cargarCandidatos(eleccionSeleccionadaId);
      checkIfUserHasVoted(eleccionSeleccionadaId, usuarioId);
    } else if (eleccionSeleccionadaId !== null && usuarioId === null) {
      cargarCandidatos(eleccionSeleccionadaId);
      setHasVotedInSelectedElection(false);
    } else {
      setCandidatos([]);
      setHasVotedInSelectedElection(false);
    }
  }, [eleccionSeleccionadaId, usuarioId, cargarCandidatos, checkIfUserHasVoted]);

  // --- Lógica para Emitir Voto ---

  const emitirVoto = async (candidaturaId: number) => {
    if (usuarioId === null) {
      Alert.alert('Error', 'No se pudo identificar al usuario. Por favor, reinicie la aplicación o inicie sesión.');
      return;
    }
    if (eleccionSeleccionadaId === null) {
      Alert.alert('Error', 'No se ha seleccionado ninguna elección.');
      return;
    }

    const eleccion = elecciones.find(e => e.id === eleccionSeleccionadaId);
    if (!eleccion) {
      Alert.alert('Error', 'La elección seleccionada no fue encontrada.');
      return;
    }

    const estadoActual = calcularEstadoEleccion(eleccion);

    if (estadoActual !== 'activa') {
      Alert.alert('Error', `No puedes votar en una elección que está "${estadoActual}". Solo se puede votar en elecciones activas.`);
      return;
    }

    if (hasVotedInSelectedElection) {
      Alert.alert('Advertencia', 'Ya has votado en esta elección. No se permite votar más de una vez.');
      return;
    }

    try {
      const voteData = {
        userid: usuarioId,
        eleccionid: eleccionSeleccionadaId,
        candidaturaid: candidaturaId,
      };

      const { error } = await supabase.from('votos').insert([voteData]);

      if (error) {
        if (error.code === '23505') {
          Alert.alert('Error de Voto', 'Ya has votado en esta elección. No se permite votar más de una vez.');
          setHasVotedInSelectedElection(true);
        } else {
          Alert.alert('Error al Votar', `No se pudo registrar tu voto: ${error.message}`);
        }
        throw error;
      }

      Alert.alert('¡Voto Registrado!', 'Tu voto ha sido registrado exitosamente.');
      setHasVotedInSelectedElection(true);
    } catch (error: any) {
      
    }
  };

 
  const toggleExpand = (electionId: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (expandedElectionId === electionId) {
      setExpandedElectionId(null);
      setEleccionSeleccionadaId(null); 
    } else {
      setExpandedElectionId(electionId);
      setEleccionSeleccionadaId(electionId); 
    }
  };

  

  if (loadingInitial) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0000ff" />
        <Text>Cargando elecciones...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🗳️ Elecciones Disponibles</Text>

      <Button
        title="Actualizar Elecciones"
        onPress={cargarElecciones}
        color="#2980b9"
      />

      {elecciones.length === 0 ? (
        <Text style={styles.noElectionsText}>No hay elecciones disponibles en este momento.</Text>
      ) : (
        <FlatList
          data={elecciones}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => {
            const isExpanded = expandedElectionId === item.id;
            const estadoEleccion = calcularEstadoEleccion(item);
            const canVote = estadoEleccion === 'activa' && usuarioId !== null && !hasVotedInSelectedElection;

            return (
              <TouchableOpacity
                style={[styles.box, isExpanded && styles.expandedBox]}
                onPress={() => toggleExpand(item.id)}
                activeOpacity={0.8}
              >
                <Text style={styles.subtitle}>{item.nombre}</Text>
                <Text>{item.descripcion}</Text>
                <Text style={styles.electionStatus}>
                  Estado:
                  <Text style={[
                    styles.statusText,
                    estadoEleccion === 'activa' && styles.statusActive,
                    estadoEleccion === 'programada' && styles.statusUpcoming,
                    estadoEleccion === 'finalizada' && styles.statusFinished,
                  ]}> {estadoEleccion.toUpperCase()}</Text>
                </Text>
                <Text style={styles.electionDates}>
                  Inicio: {new Date(item.fecha_inicio).toLocaleString()}
                </Text>
                <Text style={styles.electionDates}>
                  Fin: {new Date(item.fecha_fin).toLocaleString()}
                </Text>

                {isExpanded && (
                  <View style={styles.candidatesSection}>
                    <Text style={styles.candidatesTitle}>Candidatos:</Text>
                    {loadingCandidates || checkingVote ? (
                      <ActivityIndicator size="small" color="#0000ff" />
                    ) : candidatos.length === 0 ? (
                      <Text style={styles.noCandidatosText}>No hay candidatos registrados para esta elección.</Text>
                    ) : hasVotedInSelectedElection && eleccionSeleccionadaId === item.id ? (
                      <Text style={styles.votedMessage}>¡Ya has votado en esta elección!</Text>
                    ) : (
                      <FlatList
                        data={candidatos}
                        keyExtractor={(candidateItem) => candidateItem.id.toString()}
                        renderItem={({ item: candidateItem }) => (
                          <View style={styles.candidateBox}>
                            <Text style={styles.candidateName}>
                              {candidateItem.users?.username || 'Nombre Desconocido'}
                            </Text>
                            <Text>Propuesta: {candidateItem.propuesta || 'N/A'}</Text>
                            <Button
                              title="Votar por este candidato"
                              onPress={() => emitirVoto(candidateItem.id)}
                              disabled={!canVote}
                              color={canVote ? "#27ae60" : "#95a5a6"}
                            />
                          </View>
                        )}
                      />
                    )}
                  </View>
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

// --- Estilos  ---
const styles = StyleSheet.create({
  container: { flex: 1, padding: 15, backgroundColor: '#f9f9f9' },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f9f9f9'
  },
  title: { fontSize: 24, fontWeight: 'bold', marginVertical: 15, textAlign: 'center', color: '#333' },
  subtitle: { fontSize: 18, fontWeight: '600', marginBottom: 5, color: '#333' },
  electionStatus: { marginTop: 5, fontStyle: 'italic', color: '#666' },
  electionStatusDetail: { fontSize: 16, marginBottom: 10, textAlign: 'center', color: '#333' },
  electionDates: { fontSize: 13, color: '#777', marginBottom: 5 },
  box: {
    marginBottom: 15,
    padding: 15,
    backgroundColor: '#ffffff',
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderLeftWidth: 5,
    borderLeftColor: '#3498db',
  },
  expandedBox: {
    borderLeftColor: '#28a745',
    paddingBottom: 20, 
  },
  candidatesSection: {
    marginTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    paddingTop: 10,
  },
  candidatesTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  candidateBox: {
    backgroundColor: '#f0f8ff', 
    padding: 10,
    borderRadius: 6,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#add8e6',
  },
  candidateName: { fontWeight: '700', fontSize: 16, marginBottom: 5, color: '#333' },
  noElectionsText: { fontStyle: 'italic', marginTop: 20, textAlign: 'center', fontSize: 16, color: '#777' },
  noCandidatosText: { fontStyle: 'italic', marginTop: 20, textAlign: 'center', fontSize: 16, color: '#777' },
  votedMessage: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#28a745',
    textAlign: 'center',
    marginTop: 15,
    backgroundColor: '#e9f7ef',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#28a745',
  },
  statusText: {
    fontWeight: 'bold',
    marginLeft: 5,
  },
  statusActive: {
    color: '#28a745',
  },
  statusUpcoming: {
    color: '#ffc107',
  },
  statusFinished: {
    color: '#dc3545',
  },
});