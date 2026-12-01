<script setup>
import { computed, useId } from 'vue'
import { PhWarningCircle } from '@phosphor-icons/vue'
import { bacaAngka } from '../lib/barangForm'
import { cegahKarakterBukanAngka, saringAngka, tempelAngkaKe } from '../lib/masukan'
import { formatRupiah } from '../lib/uang'

const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, required: true },
  galat: String,
  bantuan: String,
  angka: Boolean, // hanya digit
  uang: Boolean, // angka + tampilkan format rupiah di bawahnya
  maxlength: Number, // untuk kolom angka: jumlah digit maksimum (bawaan: uang 10, PIN 6, angka lain 9)
  daftar: Array, // saran untuk datalist
  placeholder: String,
  rahasia: Boolean, // kolom PIN: 6 angka, disembunyikan, dan tidak ditawarkan untuk disimpan peramban
  tipeInput: { type: String, default: 'text' }, // 'text' atau 'email'
})
const emit = defineEmits(['update:modelValue'])
const id = useId()
const idDaftar = `${id}-daftar`

// Kolom angka (termasuk uang dan PIN): hanya digit, saat mengetik maupun menempel, dengan batas panjang.
const modeAngka = computed(() => props.angka || props.uang || props.rahasia)
const batasDigit = computed(() => props.maxlength ?? (props.rahasia ? 6 : props.uang ? 10 : 9))

// Kolom PIN bukan kolom sandi login: type="password" membuat Chrome menawarkan "Save password?" setelah formulir
// dikirim. Disamarkan dengan CSS (type text), dan pengelola kata sandi diminta mengabaikannya. Peramban yang tidak
// mendukung penyamaran CSS memakai type="password" sebagai cadangan (lebih baik tersamar daripada terlihat).
const dukungSamar = typeof CSS !== 'undefined' && CSS.supports?.('-webkit-text-security', 'disc')
const tipe = props.rahasia && !dukungSamar ? 'password' : props.tipeInput === 'email' ? 'email' : 'text'

function ketik(e) {
  const v = modeAngka.value ? saringAngka(e.target.value, batasDigit.value) : e.target.value
  if (v !== e.target.value) e.target.value = v
  emit('update:modelValue', v)
}
function sebelumMasuk(e) {
  if (modeAngka.value) cegahKarakterBukanAngka(e)
}
function tempel(e) {
  if (modeAngka.value) emit('update:modelValue', tempelAngkaKe(e, batasDigit.value))
}

const rupiah = computed(() => {
  if (!props.uang) return ''
  const n = bacaAngka(props.modelValue)
  return n === null ? '' : formatRupiah(n)
})
</script>

<template>
  <div>
    <label :for="id" class="text-sm font-medium">{{ label }}</label>
    <input
      :id="id"
      :value="modelValue"
      :type="tipe"
      :autocomplete="rahasia ? (tipe === 'password' ? 'new-password' : 'off') : tipeInput === 'email' ? 'email' : 'off'"
      :autocapitalize="rahasia || tipeInput === 'email' ? 'off' : undefined"
      :autocorrect="rahasia || tipeInput === 'email' ? 'off' : undefined"
      :spellcheck="rahasia || tipeInput === 'email' ? 'false' : undefined"
      :data-lpignore="rahasia ? 'true' : undefined"
      :data-1p-ignore="rahasia ? 'true' : undefined"
      :data-bwignore="rahasia ? 'true' : undefined"
      :data-form-type="rahasia ? 'other' : undefined"
      :inputmode="modeAngka ? 'numeric' : tipeInput === 'email' ? 'email' : undefined"
      :pattern="modeAngka ? '[0-9]*' : undefined"
      :maxlength="modeAngka ? batasDigit : maxlength"
      :placeholder="placeholder"
      :list="daftar && daftar.length ? idDaftar : undefined"
      :aria-invalid="!!galat"
      :aria-describedby="galat || bantuan || rupiah ? `${id}-info` : undefined"
      class="mt-1 h-12 w-full rounded-tombol border bg-white px-3 text-base"
      :class="[galat ? 'border-bad' : 'border-line', modeAngka ? 'angka' : '', rahasia && tipe === 'text' ? '[-webkit-text-security:disc]' : '']"
      @beforeinput="sebelumMasuk"
      @paste="tempel"
      @input="ketik"
    />
    <datalist v-if="daftar && daftar.length" :id="idDaftar">
      <option v-for="d in daftar" :key="d" :value="d" />
    </datalist>
    <div :id="`${id}-info`">
      <p v-if="galat" class="mt-1 flex items-start gap-1 text-sm text-bad" role="alert">
        <PhWarningCircle :size="18" class="mt-0.5 shrink-0" aria-hidden="true" />{{ galat }}
      </p>
      <p v-else-if="rupiah" class="angka mt-1 text-sm text-muted">{{ rupiah }}</p>
      <p v-if="bantuan && !galat" class="mt-1 text-sm text-muted">{{ bantuan }}</p>
    </div>
  </div>
</template>
