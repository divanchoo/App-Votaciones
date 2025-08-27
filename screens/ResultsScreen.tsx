import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
  ScrollView,
  Platform,
  LayoutAnimation, 
  UIManager, 
} from 'react-native';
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
  fecha_inicio: string;
  fecha_fin: string;
  estado: 'activa' | 'finalizada' | 'programada';
};

type CandidatoResultado = {
  candidatura_id: number;
  candidate_name: string;
  total_votes: number;
  percentage?: number;
  isWinner?: boolean;
};

export default function ResultsScreen() {
  const [elecciones, setElecciones] = useState<Eleccion[]>([]);
  const [eleccionSeleccionadaId, setEleccionSeleccionadaId] = useState<number | null>(null);
  const [resultados, setResultados] = useState<CandidatoResultado[]>([]);
  const [loadingElections, setLoadingElections] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);
  const [totalVotosEleccion, setTotalVotosEleccion] = useState<number>(0);
  const [expandedElectionId, setExpandedElectionId] = useState<number | null>(null); 

  const calcularEstadoEleccion = useCallback((eleccion: Eleccion): Eleccion['estado'] => {
    const ahora = new Date();
    const inicio = new Date(eleccion.fecha_inicio);
    const fin = new Date(eleccion.fecha_fin);

    if (ahora < inicio) {
      return 'programada';
    } else if (ahora >= inicio && ahora <= fin) {
      return 'activa';
    } else {
      return 'finalizada';
    }
  }, []);

  const cargarElecciones = useCallback(async () => {
    setLoadingElections(true);
    try {
      const { data, error } = await supabase
        .from('eleccions')
        .select('id, nombre, descripcion, fecha_inicio, fecha_fin')
        .order('fecha_inicio', { ascending: false });

      if (error) {
        console.error('ResultsScreen: Error al cargar elecciones:', error.message);
        throw error;
      }

      const todasLasElecciones = (data as Eleccion[]).map(e => ({
        ...e,
        estado: calcularEstadoEleccion(e),
      }));

      setElecciones(todasLasElecciones);

      
      if (todasLasElecciones.length > 0 && eleccionSeleccionadaId === null) {
        setEleccionSeleccionadaId(todasLasElecciones[0].id);
        setExpandedElectionId(todasLasElecciones[0].id); 
      } else if (todasLasElecciones.length === 0) {
        setEleccionSeleccionadaId(null);
        setExpandedElectionId(null);
        setResultados([]);
      }
    } catch (error: any) {
      console.error('ResultsScreen: Error cargando elecciones:', error.message);
      Alert.alert('Error de Carga', `Error cargando elecciones: ${error.message}`);
    } finally {
      setLoadingElections(false);
    }
  }, [calcularEstadoEleccion, eleccionSeleccionadaId]); 

  const cargarResultadosEleccion = useCallback(async (eleccionId: number) => {
    setLoadingResults(true);
    setResultados([]);
    setTotalVotosEleccion(0);
    console.log(`ResultsScreen: Cargando resultados para Elección ID: ${eleccionId}`);

    const currentElection = elecciones.find(e => e.id === eleccionId);
    const electionStatus = currentElection ? calcularEstadoEleccion(currentElection) : null;

    try {
      const { data, error } = await supabase
        .from('votos')
        .select(`
          candidaturaid,
          candidaturas (
            id,
            users (username)
          )
        `)
        .eq('eleccionid', eleccionId);

      if (error) {
        console.error('ResultsScreen: Error de Supabase al cargar resultados:', error.message);
        throw error;
      }

      if (!data || data.length === 0) {
        console.log('ResultsScreen: No se encontraron votos para la elección', eleccionId);
        setTotalVotosEleccion(0);
        setResultados([]);
        return;
      }

      const votosPorCandidato: { [key: number]: { count: number; name: string } } = {};
      let totalVotos = 0;

      data.forEach((voto: any) => {
        const candidatura = voto.candidaturas;
        if (candidatura && candidatura.users) {
          const id = candidatura.id;
          const name = candidatura.users.username;

          if (!votosPorCandidato[id]) {
            votosPorCandidato[id] = { count: 0, name: name };
          }
          votosPorCandidato[id].count++;
          totalVotos++;
        }
      });

      const resultadosProcesados: CandidatoResultado[] = Object.keys(votosPorCandidato)
        .map(key => {
          const id = parseInt(key, 10);
          const { count, name } = votosPorCandidato[id];
          const percentage = totalVotos > 0 ? (count / totalVotos) * 100 : 0;
          return {
            candidatura_id: id,
            candidate_name: name,
            total_votes: count,
            percentage: parseFloat(percentage.toFixed(2)),
          };
        })
        .sort((a, b) => b.total_votes - a.total_votes);

      let resultadosConGanadores: CandidatoResultado[] = resultadosProcesados;
      
      if (electionStatus === 'finalizada' && resultadosProcesados.length > 0) {
        const maxVotes = resultadosProcesados[0].total_votes;
        resultadosConGanadores = resultadosProcesados.map(c => ({
          ...c,
          isWinner: c.total_votes === maxVotes && maxVotes > 0,
        }));
      }

      setResultados(resultadosConGanadores);
      setTotalVotosEleccion(totalVotos);
      console.log('ResultsScreen: Resultados cargados y procesados:', resultadosConGanadores);
    } catch (error: any) {
      console.error('ResultsScreen: Error general al cargar resultados:', error.message);
      Alert.alert('Error de Carga', `Error cargando resultados: ${error.message}`);
      setResultados([]);
      setTotalVotosEleccion(0);
    } finally {
      setLoadingResults(false);
    }
  }, [calcularEstadoEleccion, elecciones]);

  useEffect(() => {
    cargarElecciones();
  }, [cargarElecciones]);

  
  useEffect(() => {
    if (eleccionSeleccionadaId !== null) {
      cargarResultadosEleccion(eleccionSeleccionadaId);
    } else {
      setResultados([]);
      setTotalVotosEleccion(0);
    }
  }, [eleccionSeleccionadaId, cargarResultadosEleccion]);

 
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

  if (loadingElections) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0000ff" />
        <Text style={styles.loadingText}>Cargando todas las elecciones...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>📊 Resultados de Elecciones</Text>

      <TouchableOpacity
        style={styles.refreshButton}
        onPress={cargarElecciones}
        activeOpacity={0.7}
      >
        <Text style={styles.refreshButtonText}>Actualizar Elecciones</Text>
      </TouchableOpacity>

      {elecciones.length === 0 ? (
        <Text style={styles.noElectionsText}>No hay elecciones disponibles para mostrar resultados.</Text>
      ) : (
        <FlatList
          data={elecciones}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => {
            const isExpanded = expandedElectionId === item.id;
            const estadoEleccion = calcularEstadoEleccion(item); 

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
                  Inicio: {new Date(item.fecha_inicio).toLocaleDateString()}
                </Text>
                <Text style={styles.electionDates}>
                  Fin: {new Date(item.fecha_fin).toLocaleDateString()}
                </Text>

                {isExpanded && (
                  <View style={styles.resultsSection}>
                    {loadingResults ? (
                      <ActivityIndicator size="small" color="#0000ff" style={styles.activityIndicator} />
                    ) : estadoEleccion === 'programada' ? (
                      <Text style={styles.infoMessage}>Los resultados estarán disponibles una vez la elección haya iniciado o finalizado.</Text>
                    ) : resultados.length === 0 || eleccionSeleccionadaId !== item.id ? ( // Verifica si los resultados pertenecen a la elección expandida
                      <Text style={styles.infoMessage}>No se encontraron votos para esta elección aún.</Text>
                    ) : (
                      <>
                        <Text style={styles.totalVotesText}>Total de Votos Emitidos: {totalVotosEleccion}</Text>
                        {estadoEleccion === 'activa' && (
                          <Text style={styles.partialResultsNote}>¡Estos son resultados parciales y pueden cambiar!</Text>
                        )}
                        <FlatList
                          data={resultados}
                          keyExtractor={(candidateResult) => candidateResult.candidatura_id.toString()}
                          renderItem={({ item: candidateResult }) => (
                            <View style={[styles.candidateResultCard, candidateResult.isWinner && styles.winnerCard]}>
                              <View style={styles.resultHeader}>
                                <Text style={styles.candidateName}>{candidateResult.candidate_name}</Text>
                                {candidateResult.isWinner && estadoEleccion === 'finalizada' && (
                                  <Text style={styles.winnerTag}>¡GANADOR! 🏆</Text>
                                )}
                              </View>
                              <Text style={styles.voteCount}>Votos: {candidateResult.total_votes}</Text>
                              <Text style={styles.votePercentage}>Porcentaje: {candidateResult.percentage}%</Text>
                            </View>
                          )}
                        />
                      </>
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 15,
    backgroundColor: '#f9f9f9',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f9f9f9',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#555',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginVertical: 15,
    textAlign: 'center',
    color: '#333',
  },
  refreshButton: {
    backgroundColor: '#2980b9', 
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignSelf: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  refreshButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  noElectionsText: {
    fontStyle: 'italic',
    marginTop: 20,
    textAlign: 'center',
    fontSize: 16,
    color: '#777',
  },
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
  subtitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 5,
    color: '#333',
  },
  electionStatus: {
    marginTop: 5,
    fontStyle: 'italic',
    color: '#666',
  },
  electionDates: {
    fontSize: 13,
    color: '#777',
    marginBottom: 5,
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
  resultsSection: {
    marginTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    paddingTop: 10,
  },
  infoMessage: {
    fontStyle: 'italic',
    marginTop: 20,
    textAlign: 'center',
    fontSize: 15,
    color: '#7F8C8D',
    paddingHorizontal: 20,
  },
  activityIndicator: {
    marginVertical: 20,
  },
  totalVotesText: {
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
    marginVertical: 15,
    color: '#34495E',
    backgroundColor: '#ECF0F1',
    padding: 10,
    borderRadius: 8,
  },
  partialResultsNote: {
    fontSize: 14,
    fontStyle: 'italic',
    color: '#E67E22',
    textAlign: 'center',
    marginBottom: 15,
    paddingHorizontal: 10,
  },
  candidateResultCard: {
    backgroundColor: '#f0f8ff', 
    borderRadius: 6,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#add8e6', 
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  winnerCard: {
    borderColor: '#28a745', 
    borderWidth: 2,
    backgroundColor: '#e9f7ef', 
  },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  candidateName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#333',
  },
  winnerTag: {
    backgroundColor: '#28a745',
    color: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 5,
    fontWeight: 'bold',
    fontSize: 12,
  },
  voteCount: {
    fontSize: 14,
    color: '#555',
    marginBottom: 2,
  },
  votePercentage: {
    fontSize: 15,
    fontWeight: '600',
    color: '#3498DB',
  },
});