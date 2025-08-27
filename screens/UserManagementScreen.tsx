import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  Button,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import FlashMessage, { showMessage } from 'react-native-flash-message';
import bcrypt from 'bcryptjs';
import { supabase } from '../lib/supabase';

type Usuario = {
  id: number;
  identificacion: string;
  username: string;
  role: 'ADMIN' | 'ADMINISTRATIVO' | 'CANDIDATO' | 'VOTANTE';
};

export default function UserManagementScreen() {
  const [identificacion, setIdentificacion] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Usuario['role']>('ADMINISTRATIVO');
  const [adminValid, setAdminValid] = useState(false);
  const [adminId, setAdminId] = useState<number | null>(null);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [editandoId, setEditandoId] = useState<number | null>(null);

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
    const verificarRol = async () => {
      const usuario = await AsyncStorage.getItem('usuario');
      if (usuario) {
        const parsed = JSON.parse(usuario);
        setAdminValid(parsed.role === 'ADMIN');
        setAdminId(parsed.id);
        console.log('Usuario desde AsyncStorage:', parsed);
      }
    };
    verificarRol();
  }, []);

  const cargarUsuarios = async () => {
    const { data, error } = await supabase.from('users').select('id, identificacion, username, role');
    if (error) {
      mostrarMensaje(`Error cargando usuarios: ${error.message}`, 'danger');
    } else if (data) {
      setUsuarios(data as Usuario[]);
    }
  };

  useEffect(() => {
    if (adminValid) {
      cargarUsuarios();
    }
  }, [adminValid]);

  const limpiarFormulario = () => {
    setIdentificacion('');
    setUsername('');
    setPassword('');
    setRole('ADMINISTRATIVO');
    setEditandoId(null);
  };

  const handleCreateOrUpdateUser = async () => {
    if (!identificacion || !username || (!editandoId && !password) || !role) {
      mostrarMensaje('Todos los campos son obligatorios', 'warning');
      return;
    }

    try {
      if (editandoId) {
        const updates: any = {
          identificacion,
          username,
          role,
        };
        if (password) {
          const hashed = await bcrypt.hash(password, 10);
          updates.password_hash = hashed;
        }
        const { error } = await supabase.from('users').update(updates).eq('id', editandoId);
        if (error) {
          mostrarMensaje(`Error actualizando usuario: ${error.message}`, 'danger');
        } else {
          mostrarMensaje('Usuario actualizado correctamente', 'success');
          limpiarFormulario();
          cargarUsuarios();
        }
      } else {
        const hashed = await bcrypt.hash(password, 10);
        const { error } = await supabase.from('users').insert([{
          identificacion,
          username,
          password_hash: hashed,
          role,
        }]);
        if (error) {
          mostrarMensaje(`Error creando usuario: ${error.message}`, 'danger');
        } else {
          mostrarMensaje('Usuario creado exitosamente', 'success');
          limpiarFormulario();
          cargarUsuarios();
        }
      }
    } catch (e) {
      mostrarMensaje('Error general en la operación', 'danger');
    }
  };

  const handleEditarUsuario = (usuario: Usuario) => {
    setIdentificacion(usuario.identificacion);
    setUsername(usuario.username);
    setPassword('');
    setRole(usuario.role);
    setEditandoId(usuario.id);
  };

  const handleEliminarUsuario = async (id: number) => {
    console.log('Intentando eliminar id:', id, 'AdminId actual:', adminId);
    if (adminId !== null && adminId.toString() === id.toString()) {
      mostrarMensaje('No puedes eliminar tu propio usuario (admin)', 'warning');
      return;
    }

    const { error } = await supabase.from('users').delete().eq('id', id);
    if (error) {
      mostrarMensaje(`Error eliminando usuario: ${error.message}`, 'danger');
    } else {
      mostrarMensaje('Usuario eliminado correctamente', 'success');
      cargarUsuarios();
    }
  };

  if (!adminValid) {
    return (
      <View style={styles.container}>
        <Text style={styles.block}>⛔ Acceso denegado</Text>
        <FlashMessage position="top" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>👤 Gestión de Usuarios</Text>

      {Platform.OS === 'web' && (
        <>
          <TextInput
            placeholder="Identificación"
            style={styles.input}
            value={identificacion}
            onChangeText={setIdentificacion}
          />
          <TextInput
            placeholder="Nombre de usuario"
            style={styles.input}
            value={username}
            onChangeText={setUsername}
          />
          <TextInput
            placeholder="Contraseña"
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <Text style={styles.label}>Rol del usuario:</Text>
          <View style={styles.pickerRow}>
            {['ADMINISTRATIVO', 'CANDIDATO', 'VOTANTE'].map(r => (
              <Button
                key={r}
                title={r}
                color={role === r ? '#007bff' : '#aaa'}
                onPress={() => setRole(r as Usuario['role'])}
              />
            ))}
          </View>

          <Button
            title={editandoId ? 'Actualizar usuario' : 'Crear usuario'}
            onPress={handleCreateOrUpdateUser}
          />
        </>
      )}

      <Text style={styles.subtitle}>📋 Usuarios registrados:</Text>
      <FlatList
        data={usuarios}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
          <View style={styles.userRow}>
            <Text>🆔 {item.identificacion}</Text>
            <Text>👤 {item.username}</Text>
            <Text>🎓 {item.role}</Text>
            <View style={styles.actionsRow}>
              <TouchableOpacity onPress={() => handleEditarUsuario(item)} style={styles.editButton}>
                <Text style={styles.buttonText}>Editar</Text>
              </TouchableOpacity>
              {item.id !== adminId && (
                <TouchableOpacity onPress={() => handleEliminarUsuario(item.id)} style={styles.deleteButton}>
                  <Text style={styles.buttonText}>Eliminar</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      />

      <FlashMessage position="top" duration={3000} floating hideOnPress />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, backgroundColor: '#fff', flex: 1 },
  title: { fontSize: 24, textAlign: 'center', marginBottom: 20 },
  subtitle: { fontSize: 18, marginVertical: 10, fontWeight: 'bold' },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 10, marginBottom: 10 },
  label: { fontWeight: 'bold', marginBottom: 5 },
  pickerRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 },
  userRow: { padding: 10, borderBottomWidth: 1, borderBottomColor: '#eee' },
  actionsRow: { flexDirection: 'row', marginTop: 5 },
  editButton: { backgroundColor: '#007bff', padding: 6, borderRadius: 5, marginRight: 10 },
  deleteButton: { backgroundColor: '#dc3545', padding: 6, borderRadius: 5 },
  buttonText: { color: '#fff', fontWeight: 'bold' },
  block: { padding: 20, textAlign: 'center', fontSize: 18, color: 'red' },
});
