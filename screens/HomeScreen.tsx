import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Button, ScrollView } from 'react-native'; 
import { useNavigation, CommonActions } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { showMessage } from 'react-native-flash-message'; 


type CurrentUser = {
  id: number;
  role: 'ADMIN' | 'ADMINISTRATIVO' | 'CANDIDATO' | 'VOTANTE';
  username: string;
};

export default function HomeScreen() {
  const navigation = useNavigation();
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true); 

  useEffect(() => {
    const loadUserData = async () => {
      try {
        const userString = await AsyncStorage.getItem('usuario');
        if (userString) {
          const user: CurrentUser = JSON.parse(userString);
          setCurrentUser(user);
        } else {
          
          showMessage({
            message: "Sesión no encontrada. Por favor, inicie sesión.",
            type: "info",
            duration: 4000,
          });
          navigation.dispatch(
            CommonActions.reset({
              index: 0,
              routes: [{ name: 'Login' }],
            })
          );
        }
      } catch (error) {
        console.error("Error al cargar datos del usuario desde AsyncStorage:", error);
        showMessage({
          message: "Error al cargar su información.",
          type: "danger",
        });
        
        navigation.dispatch(
          CommonActions.reset({
            index: 0,
            routes: [{ name: 'Login' }],
          })
        );
      } finally {
        setLoading(false); 
      }
    };

    loadUserData();
  }, []); 

  
  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.text}>Cargando información del usuario...</Text>
      </View>
    );
  }

  
  if (!currentUser) {
    return (
      <View style={styles.container}>
        <Text style={styles.text}>Error: No se pudo cargar la información del usuario.</Text>
        <Button title="Ir a Iniciar Sesión" onPress={() => navigation.navigate('Login' as never)} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.text}>
        ¡Bienvenido, {currentUser.username} ({currentUser.role})!
      </Text>    

      
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1, 
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#f0f2f5', 
  },
  text: {
    fontSize: 26,
    fontWeight: 'bold',
    marginBottom: 30,
    textAlign: 'center',
    color: '#333',
  },
  buttonContainer: {
    width: '80%', 
    marginBottom: 20, 
  },
  buttonSpacer: {
    height: 15, 
  },
});