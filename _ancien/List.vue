<script setup>
import { ref } from 'vue'

// la liste des taches vient de App.vue
const props = defineProps(['taches'])
const emit = defineEmits(['supprimer', 'modifier'])

// numero de la tache qu'on est en train de modifier (-1 = aucune)
const numeroEdition = ref(-1)
const nouveauTexte = ref('')

function commencerModif(numero, texte) {
  numeroEdition.value = numero
  nouveauTexte.value = texte
}

function validerModif(numero) {
  emit('modifier', numero, nouveauTexte.value)
  numeroEdition.value = -1
}

function supprimerTache(numero) {
  emit('supprimer', numero)
}
</script>

<template>
  <ul>
    <li v-for="(tache, index) in props.taches" :key="index">
      <!-- si on modifie cette tache -->
      <div v-if="numeroEdition == index">
        <input type="text" v-model="nouveauTexte" />
        <button @click="validerModif(index)">OK</button>
      </div>

      <!-- sinon on affiche normalement -->
      <div v-else>
        {{ tache }}
        <button @click="commencerModif(index, tache)">Modifier</button>
        <button @click="supprimerTache(index)">X</button>
      </div>
    </li>
  </ul>
</template>

<style scoped>
ul {
  list-style-type: none;
  padding: 0;
}

li {
  margin-bottom: 8px;
}
</style>
