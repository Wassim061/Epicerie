<script setup>
import { ref } from 'vue'

const emit = defineEmits(['ajouter'])

// ce que l'utilisateur ecrit dans le champ
const texte = ref('')

function envoyer() {
  if (texte.value == '') {
    return
  }
  emit('ajouter', texte.value)
  texte.value = ''
}
</script>

<template>
  <form @submit.prevent="envoyer">
    <input type="text" v-model="texte" placeholder="Quelque chose à faire" />
    <button type="submit">Ajouter</button>
  </form>
</template>

<style scoped>
form {
  background-color: lightgray;
  padding: 10px;
  border: 2px solid gray;
}

input {
  width: 65%;
  padding: 5px;
}

button {
  padding: 5px;
}
</style>
