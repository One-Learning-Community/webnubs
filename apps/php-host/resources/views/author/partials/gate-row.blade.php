{{-- One gate's controls, for a saved gate and for the new-row <template> alike. Slots are the SAVED ones. --}}
<label>Slot
  <select name="slotId">
    <option value="">Choose a slot…</option>
    @foreach ($savedSlots as $slot)
    <option value="{{ $slot['slotId'] }}" @selected($slot['slotId'] === $gate['slotId'])>{{ $slot['label'] !== '' ? $slot['label'] : $slot['slotId'] }}</option>
    @endforeach
  </select>
</label>
<label>is available when slot
  <select name="observedSlotId">
    <option value="">Choose a slot…</option>
    @foreach ($savedSlots as $slot)
    <option value="{{ $slot['slotId'] }}" @selected($slot['slotId'] === $gate['observedSlotId'])>{{ $slot['label'] !== '' ? $slot['label'] : $slot['slotId'] }}</option>
    @endforeach
  </select>
</label>
<label>has aspect
  <select name="aspect">
    <option value="">Choose an aspect…</option>
    @foreach ($aspects as $aspect)
    <option value="{{ $aspect }}" @selected($aspect === $gate['aspect'])>{{ $aspect }}</option>
    @endforeach
  </select>
</label>
<label>equal to
  <select name="equals">
    <option value="true" @selected($gate['equals'] === 'true')>true</option>
    <option value="false" @selected($gate['equals'] === 'false')>false</option>
  </select>
</label>
<button type="button" data-row="remove">Remove gate</button>
