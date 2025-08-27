import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, FlatList, ActivityIndicator, StyleSheet, Alert, TextInput, Button, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase'; 
import { Picker } from '@react-native-picker/picker';
import { useFocusEffect } from '@react-navigation/native';


type Candidatura = {
  id: number;
  propuesta: string;
  userid: number;
  eleccionid: number;
  username?: string;
  nombre_eleccion?: string;
};

type Eleccion = {
  id: number;
  nombre: string;
  fecha_inicio: string; 
  fecha_fin: string;    
};

export default function CandidaturasScreen() {
  const [candidaturas, setCandidaturas] = useState<Candidatura[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [currentUsername, setCurrentUsername] = useState<string | null>(null);


  const [newPropuesta, setNewPropuesta] = useState('');
  const [eleccionesDisponibles, setEleccionesDisponibles] = useState<Eleccion[]>([]);
  const [selectedEleccionIdForNewCandidatura, setSelectedEleccionIdForNewCandidatura] = useState<number | null>(null);
  const [isCreatingCandidatura, setIsCreatingCandidatura] = useState(false);


  useEffect(() => {
    const loadUserData = async () => {
      console.log('CandidaturasScreen: [1] Iniciando loadUserData para obtener usuario...');
      try {
        const usuarioJSON = await AsyncStorage.getItem('usuario');
        if (usuarioJSON) {
          const usuario = JSON.parse(usuarioJSON);
          if (typeof usuario.id === 'number') {
            setCurrentUserId(usuario.id);
            setCurrentUsername(usuario.username);
            console.log('CandidaturasScreen: [1.1] ✅ Usuario de AsyncStorage cargado. ID:', usuario.id, 'Username:', usuario.username);
          } else {
            console.error('CandidaturasScreen: [1.2] ❌ ID de usuario en AsyncStorage no es numérico o es inválido:', usuario.id);
            Alert.alert('Error', 'Datos de usuario inválidos. Por favor, reinicie la sesión.');
            setLoading(false);
          }
        } else {
          console.warn('CandidaturasScreen: [1.3] ⚠️ No se encontró información del usuario en AsyncStorage.');
          Alert.alert('Error', 'No se pudo obtener la información del usuario. Por favor, inicie sesión.');
          setLoading(false);
        }
      } catch (error: any) {
        console.error('CandidaturasScreen: [1.4] ❌ Error al cargar datos del usuario desde AsyncStorage:', error);
        Alert.alert('Error', `No se pudieron cargar los datos del usuario: ${error.message}`);
        setLoading(false);
      }
    };

    loadUserData();
  }, []);

 
  const fetchCandidaturas = useCallback(async (userId: number) => {
    console.log(`CandidaturasScreen: [2] 🚀 Iniciando fetchCandidaturas para userid: ${userId}`);
    if (candidaturas.length === 0) setLoading(true);

    try {
      console.log('CandidaturasScreen: [2.1] Consultando tabla "candidaturas"...');
      const { data: candidaturasData, error: candidaturasError } = await supabase
        .from('candidaturas')
        .select('id, propuesta, userid, eleccionid')
        .eq('userid', userId);

      if (candidaturasError) {
        console.error('CandidaturasScreen: [2.2] ❌ Error al obtener candidaturas de Supabase:', candidaturasError);
        throw candidaturasError;
      }

      console.log('CandidaturasScreen: [2.3] ✅ Candidaturas obtenidas de la DB:', candidaturasData);

      if (!candidaturasData || candidaturasData.length === 0) {
        console.log('CandidaturasScreen: [2.4] ⚠️ No se encontraron candidaturas para este usuario.');
        setCandidaturas([]);
        return;
      }

      const eleccionIds = [...new Set(candidaturasData.map(c => c.eleccionid))];
      console.log('CandidaturasScreen: [2.5] Buscando nombres para IDs de elecciones:', eleccionIds);

      const { data: eleccionsData, error: eleccionsError } = await supabase
        .from('eleccions')
        .select('id, nombre')
        .in('id', eleccionIds);

      if (eleccionsError) {
        console.error('CandidaturasScreen: [2.6] ❌ Error al obtener nombres de elecciones de Supabase:', eleccionsError);
        throw eleccionsError;
      }

      console.log('CandidaturasScreen: [2.7] ✅ Nombres de elecciones obtenidos:', eleccionsData);

      const eleccionNameMap: Record<number, string> = eleccionsData
        ? eleccionsData.reduce((acc, eleccion) => {
            acc[eleccion.id] = eleccion.nombre;
            return acc;
          }, {} as Record<number, string>)
        : {};

      const finalCandidaturas = candidaturasData.map(cand => ({
        ...cand,
        username: currentUsername || 'Desconocido',
        nombre_eleccion: eleccionNameMap[cand.eleccionid] || 'Elección no encontrada',
      }));

      setCandidaturas(finalCandidaturas);
      console.log('CandidaturasScreen: [2.8] ✅ Candidaturas listas para mostrar:', finalCandidaturas);

    } catch (error: any) {
      console.error('CandidaturasScreen: [2.9] ❌ Error general en fetchCandidaturas:', error);
      if (error.code === '23503') {
        Alert.alert('Error de Datos', 'Problema con la relación de datos de una candidatura (ID de usuario o elección no válido).');
      } else if (error.message.includes('permission denied')) {
        Alert.alert('Error de Permisos', 'No tienes permiso para ver estas candidaturas. Revisa la configuración de seguridad (RLS).');
      } else {
        Alert.alert('Error', `No se pudieron cargar tus candidaturas: ${error.message}`);
      }
      setCandidaturas([]);
    } finally {
      console.log('CandidaturasScreen: [2.10] 🏁 Finalizando fetchCandidaturas. Estableciendo loading a false.');
      setLoading(false);
    }
  }, [currentUsername, candidaturas.length]);

 
  const fetchEleccionesDisponibles = useCallback(async () => {
    console.log('CandidaturasScreen: [3] 🌐 Buscando TODAS las elecciones disponibles (sin filtro de fecha)...');
    try {
      
      const { data, error } = await supabase
        .from('eleccions')
        .select('id, nombre, fecha_inicio, fecha_fin') 
        .order('nombre', { ascending: true }); 

      if (error) {
        console.error('CandidaturasScreen: [3.2] ❌ Error al obtener elecciones disponibles:', error);
        throw error;
      }

      setEleccionesDisponibles(data as Eleccion[]);
      console.log('CandidaturasScreen: [3.3] ✅ Elecciones disponibles cargadas:', data);
      if (data.length > 0) {
       
        if (selectedEleccionIdForNewCandidatura === null) {
          setSelectedEleccionIdForNewCandidatura(data[0].id);
          console.log('CandidaturasScreen: [3.4] Primera elección seleccionada por defecto:', data[0].nombre, 'ID:', data[0].id);
        }
      } else {
        console.log('CandidaturasScreen: [3.5] ⚠️ No se encontraron elecciones disponibles para el formulario.');
      }

    } catch (error: any) {
      console.error('CandidaturasScreen: [3.6] ❌ Error en fetchEleccionesDisponibles:', error);
      Alert.alert('Error', `No se pudieron cargar las elecciones disponibles: ${error.message}`);
      setEleccionesDisponibles([]);
    }
  }, [selectedEleccionIdForNewCandidatura]);

 
  useFocusEffect(
    useCallback(() => {
      console.log('CandidaturasScreen: [4] Pantalla enfocada o currentUserId cambió. currentUserId:', currentUserId);
      if (currentUserId !== null) {
        fetchCandidaturas(currentUserId);
        fetchEleccionesDisponibles();
      } else {
        console.log('CandidaturasScreen: [4.1] currentUserId es nulo, esperando a que se cargue el usuario para buscar candidaturas y elecciones.');
      }
      return () => {
       
      };
    }, [currentUserId, fetchCandidaturas, fetchEleccionesDisponibles])
  );

 
  const handleSaveCandidatura = async () => {
    console.log('CandidaturasScreen: [5] Iniciando handleSaveCandidatura...');
    console.log('CandidaturasScreen: [5.1] currentUserId:', currentUserId);
    console.log('CandidaturasScreen: [5.2] selectedEleccionIdForNewCandidatura:', selectedEleccionIdForNewCandidatura);
    console.log('CandidaturasScreen: [5.3] newPropuesta:', newPropuesta);

    if (!currentUserId || selectedEleccionIdForNewCandidatura === null || newPropuesta.trim() === '') {
      Alert.alert('Error', 'Por favor, asegúrate de haber iniciado sesión, seleccionado una elección y escrito tu propuesta.');
      console.log('CandidaturasScreen: [5.4] 🚫 Validación fallida: Campos requeridos vacíos.');
      return;
    }

    setIsCreatingCandidatura(true);
    console.log('CandidaturasScreen: [5.5] 💾 Intentando guardar/actualizar candidatura...');

    try {
      console.log(`CandidaturasScreen: [5.6] Verificando candidatura existente para userid: ${currentUserId}, eleccionid: ${selectedEleccionIdForNewCandidatura}`);
      const { data: existingCandidatura, error: checkError } = await supabase
        .from('candidaturas')
        .select('id')
        .eq('userid', currentUserId)
        .eq('eleccionid', selectedEleccionIdForNewCandidatura)
        .limit(1)
        .single();

      if (checkError && checkError.code !== 'PGRST116') {
        console.error('CandidaturasScreen: [5.7] ❌ Error al verificar candidatura existente:', checkError);
        throw checkError;
      }

      const now = new Date().toISOString();

      if (existingCandidatura) {
        console.log('CandidaturasScreen: [5.8] Candidatura existente encontrada, actualizando ID:', existingCandidatura.id);
        const { error: updateError } = await supabase
          .from('candidaturas')
          .update({ propuesta: newPropuesta, updatedat: now })
          .eq('id', existingCandidatura.id);

        if (updateError) throw updateError;
        Alert.alert('Éxito', 'Propuesta actualizada correctamente.');
        console.log('CandidaturasScreen: [5.9] ✅ Propuesta actualizada.');
      } else {
        console.log('CandidaturasScreen: [5.10] No se encontró candidatura existente, creando una nueva...');
        const { error: insertError } = await supabase
          .from('candidaturas')
          .insert({
            userid: currentUserId,
            eleccionid: selectedEleccionIdForNewCandidatura,
            propuesta: newPropuesta,
            createdat: now,
            updatedat: now
          });

        if (insertError) throw insertError;
        Alert.alert('Éxito', '¡Candidatura registrada exitosamente!');
        console.log('CandidaturasScreen: [5.11] ✅ Nueva candidatura registrada.');
      }

      setNewPropuesta('');
      setSelectedEleccionIdForNewCandidatura(null);
      fetchCandidaturas(currentUserId); 
      fetchEleccionesDisponibles(); 

    } catch (error: any) {
      console.error('CandidaturasScreen: [5.12] ❌ Error al guardar candidatura:', error);
      if (error.message.includes('permission denied')) {
        Alert.alert('Error de Permisos', 'No tienes permiso para crear/actualizar candidaturas. Revisa tus políticas de RLS.');
      } else if (error.code === '23503') {
        Alert.alert('Error de Datos', 'Parece que el usuario o la elección seleccionada no son válidos en la base de datos.');
      }
      else {
        Alert.alert('Error', `No se pudo guardar la candidatura: ${error.message}`);
      }
    } finally {
      setIsCreatingCandidatura(false);
      console.log('CandidaturasScreen: [5.13] 🏁 Finalizando guardado de candidatura.');
    }
  };

 
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0000ff" />
        <Text style={styles.loadingText}>Cargando tus candidaturas...</Text>
        <Text style={styles.loadingSubText}>Por favor, revisa la consola para depurar.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Mis Candidaturas</Text>

     
      <View style={styles.formContainer}>
        <Text style={styles.formTitle}>Candidatura Nueva</Text>
        <Text style={styles.label}>Ingresa tu propuesta:</Text>
        <TextInput
          style={styles.textInput}
          placeholder="Escribe aquí tu propuesta"
          multiline
          numberOfLines={4}
          value={newPropuesta}
          onChangeText={setNewPropuesta}
          editable={!isCreatingCandidatura}
        />

        <Text style={styles.label}>Seleccionar Elección:</Text>
        <View style={styles.pickerContainer}>
          <Picker
            selectedValue={selectedEleccionIdForNewCandidatura?.toString() || null}
            onValueChange={(itemValue: string | null) => {
              setSelectedEleccionIdForNewCandidatura(itemValue ? parseInt(itemValue, 10) : null);
            }}
            style={styles.picker}
            enabled={!isCreatingCandidatura}
          >
            <Picker.Item label="Selecciona una elección" value={null} />
            {eleccionesDisponibles.map((eleccion) => (
              <Picker.Item key={eleccion.id.toString()} label={eleccion.nombre} value={eleccion.id.toString()} />
            ))}
          </Picker>
        </View>

        <Button
          title={isCreatingCandidatura ? "Registrando..." : "Registrar Candidatura"}
          onPress={handleSaveCandidatura}
          disabled={isCreatingCandidatura || !currentUserId}
          color="#28a745"
        />
      </View>

    
      <View style={styles.listSection}>
        <Text style={styles.listTitle}>Tus Candidaturas Registradas</Text>
        {candidaturas.length === 0 ? (
          <View style={styles.noDataContainer}>
            <Text style={styles.noDataText}>Aún no estás registrado como candidato en ninguna elección.</Text>
            <Text style={styles.noDataSubText}>Usa el formulario de arriba para registrar tu primera candidatura.</Text>
          </View>
        ) : (
          <FlatList
            data={candidaturas}
            keyExtractor={(item) => item.id.toString()}
            renderItem={({ item }) => (
              <View style={styles.candidaturaBox}>
                <Text style={styles.electionName}>Elección: {item.nombre_eleccion}</Text>
                <Text style={styles.username}>Candidato: {item.username}</Text>
                <Text style={styles.propuestaText}>Propuesta: {item.propuesta || 'Sin propuesta definida'}</Text>
              </View>
            )}
            scrollEnabled={false}
          />
        )}
      </View>
    </ScrollView>
  );
}

// --- Estilos ---
const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#f0f2f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f0f2f5',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#34495e',
  },
  loadingSubText: {
    marginTop: 5,
    fontSize: 14,
    color: '#7f8c8d',
    textAlign: 'center',
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
    color: '#2c3e50',
  },
  formContainer: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 10,
    marginBottom: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  formTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 15,
    color: '#2c3e50',
    textAlign: 'center',
  },
  label: {
    fontSize: 16,
    color: '#34495e',
    marginBottom: 8,
    fontWeight: 'bold',
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 10,
    marginBottom: 15,
    fontSize: 16,
    backgroundColor: '#fdfdfd',
    textAlignVertical: 'top',
  },
  pickerContainer: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    marginBottom: 15,
    overflow: 'hidden',
    backgroundColor: '#fdfdfd',
  },
  picker: {
    height: 50,
    width: '100%',
  },
  listSection: {
    marginTop: 20,
  },
  listTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 15,
    color: '#2c3e50',
    textAlign: 'center',
  },
  candidaturaBox: {
    backgroundColor: '#fff',
    padding: 18,
    borderRadius: 10,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  electionName: {
    fontSize: 15,
    fontStyle: 'italic',
    color: '#7f8c8d',
    marginBottom: 8,
  },
  username: {
    fontWeight: 'bold',
    fontSize: 18,
    color: '#34495e',
    marginBottom: 5,
  },
  propuestaText: {
    fontSize: 14,
    color: '#555',
  },
  noDataContainer: {
    padding: 20,
    backgroundColor: '#e9ecef',
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  noDataText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#6c757d',
    textAlign: 'center',
    marginBottom: 5,
  },
  noDataSubText: {
    fontSize: 14,
    color: '#868e96',
    textAlign: 'center',
  },
});
