<script setup>
import { ref } from 'vue'
import Form from './Form.vue'
import List from './List.vue'

// la liste des taches
const taches = ref(['Jouer à Zelda', 'Acheter du lait', 'Résoudre des bugs', 'Comprendre vue.js'])

function ajouterTache(texte) {
  taches.value.push(texte)
}

function supprimerTache(numero) {
  taches.value.splice(numero, 1)
}

function modifierTache(numero, texte) {
  taches.value[numero] = texte
}

function toutEffacer() {
  taches.value = []
}

function sauvegarder() {
  localStorage.setItem('taches', JSON.stringify(taches.value))
  alert('Sauvegardé !')
}
</script>

<template>
  <main>
    <span class="compteur">{{ taches.length }}</span>
    <h1>TODOLIST</h1>
    <p>Saisissez quelque chose à faire et cliquez sur Ajouter.</p>

    <Form @ajouter="ajouterTache" />
    <List :taches="taches" @supprimer="supprimerTache" @modifier="modifierTache" />

    <button @click="toutEffacer">Clear</button>
    <button @click="sauvegarder">Save</button>
  </main>
</template>

<style scoped>
main {
  width: 450px;
  padding: 20px;
  position: relative;
}

h1 {
  text-align: center;
}

.compteur {
  position: absolute;
  top: 10px;
  right: 10px;
  background-color: black;
  color: white;
  padding: 3px 6px;
}
</style>
