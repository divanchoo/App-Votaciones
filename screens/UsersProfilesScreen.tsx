import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Button,
  FlatList,
  StyleSheet,
  Platform,
  TouchableOpacity,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import FlashMessage, { showMessage } from 'react-native-flash-message';
import { supabase } from '../lib/supabase';
import { Picker } from '@react-native-picker/picker';

type Perfil = {
  id: number;
  user_id: number;
  nombres: string;
  apellidos: string;
  edad: number | null;
  genero: 'masculino' | 'femenino' | 'otro' | null;
  username?: string;
};

type CurrentUser = {
  id: number;
  role: 'ADMIN' | 'ADMINISTRATIVO' | 'CANDIDATO' | 'VOTANTE';
  username: string;
};

type UserOption = {
  id: number;
  username: string;
  identificacion: string;
};

export default function UserProfilesScreen() {
  const [perfilExistente, setPerfilExistente] = useState<Perfil | null>(null);
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [nombres, setNombres] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [edad, setEdad] = useState('');
  const [genero, setGenero] = useState<'masculino' | 'femenino' | 'otro' | null>(null);
  const [userIdInput, setUserIdInput] = useState<string>('');
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [rol, setRol] = useState<string>('');
  const [editandoProfileId, setEditandoProfileId] = useState<number | null>(null);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);

  const mostrarMensaje = (texto: string, tipo: 'success' | 'danger' | 'warning' | 'info') => {
    showMessage({
      message: texto,
      type: tipo,
      duration: 3000,
      floating: true,
      icon: tipo === 'success' ? 'success' : (tipo === 'danger' ? 'danger' : 'info'),
    });
  };

  useEffect(() => {
    const obtenerUsuario = async () => {
      const usuario = await AsyncStorage.getItem('usuario');
      if (usuario) {
        const parsed = JSON.parse(usuario);
        setCurrentUserId(parsed.id);
        setRol(parsed.role);
        cargarPerfiles(parsed.id, parsed.role);

        if (parsed.role === 'ADMIN') {
          cargarOpcionesUsuarios();
        } else {
          setUserIdInput(String(parsed.id));
          setGenero('masculino');
        }
      } else {
        mostrarMensaje('No se ha encontrado sesión de usuario.', 'warning');
      }
    };
    obtenerUsuario();
  }, []);

  const cargarOpcionesUsuarios = async () => {
    const { data, error } = await supabase.from('users').select('id, username, identificacion');
    if (error) {
      mostrarMensaje(`Error cargando usuarios para selección: ${error.message}`, 'danger');
    } else if (data) {
      setUserOptions(data as UserOption[]);
    }
  };

  const cargarPerfiles = async (id: number, role: string) => {
    let query = supabase.from('userprofiles').select(`
        id,
        user_id,
        nombres,
        apellidos,
        edad,
        genero,
        users (username)
    `);

    if (role !== 'ADMIN') {
      query = query.eq('user_id', id);
    }

    const { data, error } = await query;

    if (error) {
      mostrarMensaje(`Error al cargar perfiles: ${error.message}`, 'danger');
    } else if (data) {
      const perfilesConUsername: Perfil[] = data.map(p => ({
        ...p,
        username: p.users?.username
      }));

      if (role !== 'ADMIN' && perfilesConUsername.length > 0) {
        setPerfilExistente(perfilesConUsername[0]);
        setPerfiles([]);
      } else if (role !== 'ADMIN' && perfilesConUsername.length === 0) {
        setPerfilExistente(null);
        setPerfiles([]);
        mostrarMensaje('Crea tu perfil para empezar a usar la aplicación.', 'info');
      } else {
        setPerfiles(perfilesConUsername);
        setPerfilExistente(null);
      }
    }
  };

  const limpiarFormulario = () => {
    setNombres('');
    setApellidos('');
    setEdad('');
    setGenero(null);
    setEditandoProfileId(null);
    if (rol !== 'ADMIN') {
      setUserIdInput(String(currentUserId));
      setGenero('masculino');
    } else {
      setUserIdInput('');
    }
  };
  const handleCrearOActualizarPerfil = async () => {
    const edadNum = edad ? parseInt(edad, 10) : null;
    const targetUserId = parseInt(userIdInput, 10);

    if (!nombres || !apellidos || !userIdInput || edadNum === null || genero === null) {
      mostrarMensaje('Todos los campos son obligatorios', 'warning');
      return;
    }
    if (isNaN(edadNum)) {
      mostrarMensaje('La edad debe ser un número válido.', 'warning');
      return;
    }
    if (isNaN(targetUserId)) {
      mostrarMensaje('Debe seleccionar un ID de Usuario válido.', 'warning');
      return;
    }

    if (!editandoProfileId) {
      const { data: existingProfile, error: existingProfileError } = await supabase
        .from('userprofiles')
        .select('id')
        .eq('user_id', targetUserId)
        .single();

      if (!existingProfileError && existingProfile) {
        mostrarMensaje(`Ya existe un perfil para el ID de Usuario ${targetUserId}. Por favor, edítalo.`, 'warning');
        limpiarFormulario();
        return;
      }
      if (existingProfileError && existingProfileError.code !== 'PGRST116') {
        mostrarMensaje(`Error verificando perfil existente: ${existingProfileError.message}`, 'danger');
        limpiarFormulario();
        return;
      }
    }

    try {
      if (editandoProfileId) {
        const perfilAEditar = (rol === 'ADMIN')
          ? perfiles.find(p => p.id === editandoProfileId)
          : perfilExistente;

        if (!perfilAEditar || (rol !== 'ADMIN' && perfilAEditar.user_id !== currentUserId)) {
          mostrarMensaje('No tienes permiso para editar este perfil.', 'danger');
          return;
        }

        const { error } = await supabase.from('userprofiles')
          .update({
            nombres,
            apellidos,
            edad: edadNum,
            genero,
            user_id: targetUserId,
          })
          .eq('id', editandoProfileId);

        if (error) {
          mostrarMensaje(`Error al actualizar el perfil: ${error.message}`, 'danger');
        } else {
          mostrarMensaje('Perfil actualizado exitosamente', 'success');
          limpiarFormulario();
          cargarPerfiles(currentUserId!, rol);
        }
      } else {
        const { error } = await supabase.from('userprofiles').insert([
          {
            user_id: targetUserId,
            nombres,
            apellidos,
            edad: edadNum,
            genero,
          },
        ]);

        if (error) {
          mostrarMensaje(`Error al crear el perfil: ${error.message}`, 'danger');
        } else {
          mostrarMensaje('Perfil creado exitosamente', 'success');
          limpiarFormulario();
          cargarPerfiles(currentUserId!, rol);
        }
      }
    } catch (e: any) {
      console.error("Error en handleCrearOActualizarPerfil:", e);
      mostrarMensaje(`Error inesperado: ${e.message || 'Desconocido'}`, 'danger');
    }
  };

  const handleEditar = (perfil: Perfil) => {
    if (rol !== 'ADMIN' && perfil.user_id !== currentUserId) {
      mostrarMensaje('No tienes permiso para editar este perfil.', 'danger');
      return;
    }
    setNombres(perfil.nombres);
    setApellidos(perfil.apellidos);
    setEdad(String(perfil.edad || ''));
    setGenero(perfil.genero);
    setUserIdInput(String(perfil.user_id));
    setEditandoProfileId(perfil.id);
  };

  const handleEliminar = async (id: number, profileUserId: number) => {
    if (rol !== 'ADMIN') {
      mostrarMensaje('No tienes permisos para eliminar perfiles.', 'warning');
      return;
    }
    if (rol === 'ADMIN' && profileUserId === currentUserId) {
      mostrarMensaje('No puedes eliminar tu propio perfil.', 'warning');
      return;
    }

    try {
      const { error } = await supabase.from('userprofiles').delete().eq('id', id);
      if (error) {
        mostrarMensaje(`Error al eliminar el perfil: ${error.message}`, 'danger');
      } else {
        mostrarMensaje('Perfil eliminado exitosamente', 'success');
        cargarPerfiles(currentUserId!, rol);
      }
    } catch (e: any) {
      console.error("Error en handleEliminar:", e);
      mostrarMensaje(`Error inesperado al eliminar: ${e.message || 'Desconocido'}`, 'danger');
    }
  };

  if (currentUserId === null) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Cargando información del usuario...</Text>
        <FlashMessage position="top" />
      </View>
    );
  }

  if (rol !== 'ADMIN' && !perfilExistente && !editandoProfileId) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Crea tu Perfil</Text>
        <TextInput
          placeholder="Nombres"
          style={styles.input}
          value={nombres}
          onChangeText={setNombres}
        />
        <TextInput
          placeholder="Apellidos"
          style={styles.input}
          value={apellidos}
          onChangeText={setApellidos}
        />
        <TextInput
          placeholder="Edad"
          keyboardType="numeric"
          style={styles.input}
          value={edad}
          onChangeText={(text) => {
            if (/^\d*$/.test(text)) setEdad(text);
          }}
        />
        <Text style={styles.label}>Género:</Text>
        <View style={styles.pickerRow}>
          {['masculino', 'femenino', 'otro'].map((g) => (
            <Button
              key={g}
              title={g}
              color={genero === g ? '#007bff' : '#aaa'}
              onPress={() => setGenero(g as Perfil['genero'])}
            />
          ))}
        </View>
        <Button title="Crear mi perfil" onPress={handleCrearOActualizarPerfil} />
        <FlashMessage position="top" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>👤 Gestión de Perfil</Text>

      {(rol === 'ADMIN' || editandoProfileId || (rol !== 'ADMIN' && !perfilExistente)) && (
        <>
          {rol === 'ADMIN' && (
            <View>
              <Text style={styles.label}>Seleccionar Usuario:</Text>
              {Platform.OS === 'web' ? (
                <select
                  style={styles.webSelect}
                  value={userIdInput}
                  onChange={(e) => setUserIdInput(e.target.value)}
                >
                  <option value="">-- Seleccionar usuario --</option>
                  {userOptions.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.username} (ID: {user.id})
                    </option>
                  ))}
                </select>
              ) : (
                <Picker
                  selectedValue={userIdInput}
                  onValueChange={(itemValue: string) => setUserIdInput(itemValue)}
                  style={styles.picker}
                >
                  <Picker.Item label="-- Seleccionar usuario --" value="" />
                  {userOptions.map((user) => (
                    <Picker.Item
                      key={user.id}
                      label={`${user.username} (ID: ${user.id})`}
                      value={String(user.id)}
                    />
                  ))}
                </Picker>
              )}
            </View>
          )}

          <TextInput
            placeholder="Nombres"
            style={styles.input}
            value={nombres}
            onChangeText={setNombres}
          />
          <TextInput
            placeholder="Apellidos"
            style={styles.input}
            value={apellidos}
            onChangeText={setApellidos}
          />
          <TextInput
            placeholder="Edad"
            keyboardType="numeric"
            style={styles.input}
            value={edad}
            onChangeText={(text) => {
              if (/^\d*$/.test(text)) setEdad(text);
            }}
          />
          <Text style={styles.label}>Género:</Text>
          <View style={styles.pickerRow}>
            {['masculino', 'femenino', 'otro'].map((g) => (
              <Button
                key={g}
                title={g}
                color={genero === g ? '#007bff' : '#aaa'}
                onPress={() => setGenero(g as Perfil['genero'])}
              />
            ))}
          </View>
          <Button
            title={editandoProfileId ? 'Actualizar perfil' : 'Crear perfil'}
            onPress={handleCrearOActualizarPerfil}
          />
          {editandoProfileId && (
            <Button title="Cancelar Edición" onPress={limpiarFormulario} color="#dc3545" />
          )}
        </>
      )}

      <Text style={styles.subtitle}>📋 Perfil{rol === 'ADMIN' ? 'es' : ''}:</Text>
      <FlatList
        data={rol === 'ADMIN' ? perfiles : perfilExistente ? [perfilExistente] : []}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
          <View style={styles.userRow}>
            <Text>🆔 Usuario ID: {item.user_id}</Text>
            {item.username && <Text>👤 Username: {item.username}</Text>}
            <Text>📝 Nombres: {item.nombres} {item.apellidos}</Text>
            <Text>🎂 Edad: {item.edad || 'N/A'}</Text>
            <Text>⚧️ Género: {item.genero || 'N/A'}</Text>
            {(rol === 'ADMIN' || (currentUserId && item.user_id === currentUserId)) && (
              <View style={styles.actionsRow}>
                <TouchableOpacity onPress={() => handleEditar(item)} style={styles.editButton}>
                  <Text style={styles.buttonText}>Editar</Text>
                </TouchableOpacity>
                {rol === 'ADMIN' && (
                  <TouchableOpacity onPress={() => handleEliminar(item.id, item.user_id)} style={styles.deleteButton}>
                    <Text style={styles.buttonText}>Eliminar</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        )}
      />

      <FlashMessage position="top" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, backgroundColor: '#fff', flex: 1 },
  title: { fontSize: 24, textAlign: 'center', marginBottom: 20 },
  subtitle: { fontSize: 18, marginVertical: 10, fontWeight: 'bold' },
  input: {
    borderWidth: 1, borderColor: '#ccc', borderRadius: 8,
    padding: 10, marginBottom: 10,
  },
  label: { fontWeight: 'bold', marginBottom: 5 },
  pickerRow: {
    flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15,
  },
  userRow: {
    padding: 10, borderBottomWidth: 1, borderBottomColor: '#eee',
  },
  actionsRow: { flexDirection: 'row', marginTop: 5 },
  editButton: { backgroundColor: '#007bff', padding: 6, borderRadius: 5, marginRight: 10 },
  deleteButton: { backgroundColor: '#dc3545', padding: 6, borderRadius: 5 },
  buttonText: { color: '#fff', fontWeight: 'bold' },
  picker: {
    height: 50,
    width: '100%',
    marginBottom: 10,
    borderColor: '#ccc',
    borderWidth: 1,
    borderRadius: 8,
    backgroundColor: '#f9f9f9',
  },
  webSelect: {
    width: '100%',
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#ccc',
    borderStyle: 'solid',
    borderRadius: 8,
    backgroundColor: '#f9f9f9',
    fontSize: 16,
    cursor: 'pointer',
  },
});