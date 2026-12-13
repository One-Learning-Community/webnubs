@extends('layouts.app')

@section('title', $first->title.' with '.$second->title)

{{-- Local only (routes/web.php): two placements on one page, one import map, one boot script. --}}
@section('body')
<main>
<h1>{{ $first->title }} with {{ $second->title }}</h1>
<x-webnubs::player :contents="array_values(array_filter([$first->public_id, $second->public_id, $also]))" />
</main>
@endsection
