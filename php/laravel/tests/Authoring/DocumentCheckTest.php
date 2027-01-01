<?php

namespace Tests\Authoring;

use Illuminate\Support\Facades\File;
use LogicException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use stdClass;
use Tests\PackageTestCase;
use WebNubs\Laravel\Authoring\CheckUnavailable;
use WebNubs\Laravel\Authoring\DocumentCheck;
use WebNubs\Laravel\Authoring\DocumentProblem;
use WebNubs\Laravel\Authoring\DocumentVerdict;

/** The one check an app's save route makes: raw JSON in, one verdict out. */
final class DocumentCheckTest extends PackageTestCase
{
    use InstallsWidgets;

    protected function setUp(): void
    {
        parent::setUp();
        $this->installWidgets();
    }

    protected function tearDown(): void
    {
        $this->tearDownDistributionRoots();
        parent::tearDown();
    }

    private function check(string $json): DocumentVerdict
    {
        return $this->app->make(DocumentCheck::class)->check($json);
    }

    /** @param list<mixed> $widgets */
    private function widgets(array $widgets, array $extra = []): DocumentVerdict
    {
        return $this->check(self::document($widgets, $extra));
    }

    /** @param list<DocumentProblem> $problems
     * @return list<array{string, string}> */
    private static function found(array $problems): array
    {
        return array_map(fn (DocumentProblem $p) => [$p->rule, $p->pointer], $problems);
    }

    // Accepted ------------------------------------------------------------------------------

    #[Test]
    public function a_finished_document_is_ok(): void
    {
        $verdict = $this->widgets([$this->ask()], ['metadata' => ['assets' => []]]);

        $this->assertTrue($verdict->ok());
        $this->assertTrue($verdict->savable());
        $this->assertSame('{"ok":true}', json_encode($verdict));
    }

    #[Test]
    public function containers_two_deep_are_ok(): void
    {
        $verdict = $this->widgets([
            $this->stepper('outer', ['s-1' => 'q1', 's-2' => 'inner']),
            $this->stepper('inner', ['s-3' => 'q2']),
            $this->ask('q1'),
            $this->ask('q2'),
        ]);

        $this->assertSame([], self::found($verdict->problems));
        $this->assertTrue($verdict->ok());
    }

    #[Test]
    public function empty_objects_and_whole_number_decimals_come_back_as_they_were_sent(): void
    {
        $json = '{"widgets":['.json_encode($this->entry($this->plain, 'p', new stdClass), JSON_UNESCAPED_SLASHES).',{"widgetId":"q","module":'
            .json_encode($this->ask()['module'], JSON_UNESCAPED_SLASHES).',"configVersion":1,"config":{"stem":"é","weight":1.0,"style":{}}}],"metadata":{}}';

        $verdict = $this->check($json);

        $this->assertTrue($verdict->ok(), json_encode($verdict));
        $this->assertSame($json, $verdict->json());
        $this->assertInstanceOf(stdClass::class, $verdict->document()->widgets[0]->config);
        $this->assertInstanceOf(stdClass::class, $verdict->document()->metadata);
    }

    #[Test]
    public function a_widget_with_no_form_schema_is_accepted(): void
    {
        $this->assertTrue($this->widgets([$this->entry($this->plain, 'p', new stdClass)])->ok());
    }

    #[Test]
    public function an_entry_pinned_to_an_older_version_is_checked_against_that_version(): void
    {
        $old = $this->ask('old');
        $this->question = $this->installQuestion('export const question = 2;', 2, ['required' => ['stem', 'weight']]);

        $this->assertTrue($this->widgets([$old, $this->ask('new', ['stem' => 'x', 'weight' => 1])])->ok());
        $this->assertSame([['MIGRATE-044', '/widgets/0/config/weight']], self::found($this->widgets([$this->ask('new')])->unfinished));
    }

    // Not a document ------------------------------------------------------------------------

    /** @return list<array{string}> */
    public static function malformed(): array
    {
        return array_map(fn (string $json) => [$json], [
            '', 'not json', 'null', '[]', '{}', '1', '{"widgets":{}}', '{"widgets":[1]}', '{"widgets":[[]]}',
            '{"widgets":[],"extra":1}', '{"widgets":[],"metadata":[]}', '{"content":{"widgets":[]}}',
            // Larger than PHP can hold: it reads as infinity, which cannot be written back as JSON.
            '{"widgets":[],"metadata":{"size":1e999}}',
            '{"widgets":['.str_repeat('[', 70).str_repeat(']', 70).']}',
        ]);
    }

    #[Test]
    #[DataProvider('malformed')]
    public function anything_that_is_not_a_document_is_one_problem_and_no_exception(string $json): void
    {
        $verdict = $this->check($json);

        $this->assertSame([['document:malformed', '']], self::found($verdict->problems));
        $this->assertFalse($verdict->savable());
    }

    #[Test]
    public function an_unsavable_document_is_never_handed_out(): void
    {
        $this->expectException(LogicException::class);

        $this->check('{}')->json();
    }

    // Unfinished ----------------------------------------------------------------------------

    #[Test]
    public function an_empty_document_is_unfinished_and_says_to_choose_a_widget(): void
    {
        $verdict = $this->check('{"widgets":[]}');

        $this->assertFalse($verdict->ok());
        $this->assertTrue($verdict->savable());
        $this->assertSame([['document:empty', '/widgets']], self::found($verdict->unfinished));
        $this->assertSame('Choose a widget first.', $verdict->unfinished[0]->message);
    }

    #[Test]
    public function a_required_field_with_no_value_is_unfinished_and_can_be_saved(): void
    {
        $verdict = $this->widgets([$this->ask('q', ['weight' => 'heavy'])]);

        $this->assertFalse($verdict->ok());
        $this->assertTrue($verdict->savable());
        $this->assertSame([['MIGRATE-044', '/widgets/0/config/stem']], self::found($verdict->unfinished));
        $this->assertSame('q', $verdict->unfinished[0]->widgetId);
        $this->assertSame([], $verdict->problems, 'the rest is checked once it is filled in');
        $this->assertNotSame('', $verdict->json());
    }

    // Broken --------------------------------------------------------------------------------

    #[Test]
    public function every_broken_widget_is_reported_with_a_pointer_the_editor_can_open(): void
    {
        $verdict = $this->widgets([
            $this->stepper('outer', ['s-1' => 'q1', 's-2' => 'q2']),
            $this->ask('q1', ['stem' => 42]),
            $this->ask('q2', ['stem' => 'x', 'link' => 'http://localhost/a']),
        ]);

        $this->assertSame([['FORM-055', '/widgets/1/config/stem'], ['FORM-055', '/widgets/2/config/link']], self::found($verdict->problems));
        $this->assertSame(['q1', 'q2'], array_map(fn (DocumentProblem $p) => $p->widgetId, $verdict->problems));
        $this->assertFalse($verdict->savable());
        $this->assertSame([
            'ok' => false,
            'message' => '2 things need fixing.',
            'problems' => array_map(fn (DocumentProblem $p) => ['pointer' => $p->pointer, 'message' => $p->message], $verdict->problems),
        ], $verdict->jsonSerialize());
    }

    #[Test]
    public function the_answer_lists_what_is_broken_and_then_what_is_unfinished(): void
    {
        $answer = $this->widgets([
            $this->stepper('outer', ['s-1' => 'q1', 's-2' => 'q2']),
            $this->ask('q1', new stdClass),
            $this->ask('q2', ['stem' => 42]),
        ])->jsonSerialize();
        $this->assertSame(['/widgets/2/config/stem', '/widgets/1/config/stem'], array_column($answer['problems'], 'pointer'));

        $this->assertSame('1 thing needs fixing.', $this->widgets([$this->ask('q', new stdClass)])->jsonSerialize()['message']);
    }

    #[Test]
    public function a_shape_problem_anywhere_leaves_the_settings_unchecked(): void
    {
        $verdict = $this->widgets([[...$this->ask('q1', ['stem' => 42]), 'colour' => 1], $this->ask('q2', ['stem' => 42])]);

        $this->assertSame([['ENVELOPE-028', '/widgets/0/colour']], self::found($verdict->problems));
    }

    /** Laravel's own input decoding turns `{}` into `[]`. Re-encoding it would store a list where the widget wants an object. */
    #[Test]
    public function an_empty_object_that_arrives_as_a_list_is_refused_at_that_setting(): void
    {
        $verdict = $this->widgets([$this->ask('q', ['stem' => 'x', 'style' => []])]);
        $this->assertSame([['FORM-055', '/widgets/0/config/style']], self::found($verdict->problems));

        // The whole settings object, which would otherwise read as "nothing filled in yet".
        $verdict = $this->widgets([$this->ask('q', [])]);
        $this->assertSame([['document:config-not-an-object', '/widgets/0/config']], self::found($verdict->problems));
        $this->assertFalse($verdict->savable());
    }

    #[Test]
    public function a_widget_updated_since_the_page_opened_says_to_reload(): void
    {
        $verdict = $this->widgets([$this->entry($this->question, 'q', ['stem' => 'x'], 7)]);

        $this->assertSame([['MIGRATE-035', '/widgets/0/configVersion']], self::found($verdict->problems));
        $this->assertStringContainsString('has been updated', $verdict->problems[0]->message);
        $this->assertStringContainsString('Reload the page', $verdict->problems[0]->message);
    }

    #[Test]
    public function a_widget_that_is_not_installed_is_refused(): void
    {
        $missing = ['url' => 'https://app.test/grout/widgets/x.js', 'integrity' => 'sha256-'.base64_encode(str_repeat('x', 32))];
        foreach ([$missing, 'widgets/nope.js', null, 4] as $module) {
            $verdict = $this->widgets([['module' => $module] + $this->ask()]);
            $this->assertSame([['document:module-not-installed', '/widgets/0/module']], self::found($verdict->problems));
            $this->assertStringContainsString('reload the page', $verdict->problems[0]->message);
        }
    }

    #[Test]
    public function a_widget_that_holds_others_needs_its_list_of_them_even_an_empty_one(): void
    {
        $bare = $this->entry($this->steps, 's', ['steps' => []]);

        $this->assertSame([['document:container-without-slots', '/widgets/0/slots']], self::found($this->widgets([$bare])->problems));
        $this->assertTrue($this->widgets([$this->stepper('s', [])])->ok());
    }

    #[Test]
    public function an_asset_is_checked_against_the_documents_metadata(): void
    {
        $this->question = $this->installQuestion('export const question = 3;', 1, ['properties' => [
            'stem' => ['type' => 'string', 'x-grout' => ['field' => 'string', 'label' => 'q.stem']],
            'image' => ['type' => 'object', 'required' => ['src'], 'properties' => ['src' => ['type' => 'string', 'x-grout' => ['field' => 'url', 'label' => 'q.src']]], 'x-grout' => ['field' => 'asset-ref', 'label' => 'q.image']],
        ]]);
        $entry = $this->ask('q', ['stem' => 'x', 'image' => ['src' => 'https://a.test/leaf.png']]);

        $this->assertTrue($this->widgets([$entry], ['metadata' => ['assets' => [['source' => 'https://a.test/leaf.png']]]])->ok());
        $this->assertSame([['FORM-055', '/widgets/0/config/image/src']], self::found($this->widgets([$entry])->problems));
    }

    /** The question widget with a rule across a list, and a sentence for it in the catalogs given. */
    private function installOneCorrect(array $catalogs): void
    {
        foreach ($catalogs as $locale => $sentence) {
            $this->write("{$locale}.json", json_encode($sentence === null ? new stdClass : ['q.one' => $sentence], JSON_THROW_ON_ERROR));
        }
        $this->question = $this->installQuestion('export const question = 4;', 1, ['properties' => [
            'stem' => ['type' => 'string', 'x-grout' => ['field' => 'string', 'label' => 'q.stem']],
            'options' => [
                'type' => 'array',
                'items' => ['type' => 'object', 'properties' => ['correct' => ['type' => 'boolean', 'x-grout' => ['field' => 'boolean', 'label' => 'q.correct']]]],
                'contains' => ['properties' => ['correct' => ['const' => true]], 'required' => ['correct']],
                'x-grout' => ['field' => 'repeat', 'label' => 'q.options', 'messages' => ['contains' => 'q.one']],
            ],
        ]], ['catalogs' => array_combine(array_keys($catalogs), array_map(fn (string $l) => "{$l}.json", array_keys($catalogs)))]);
    }

    #[Test]
    public function a_rule_across_a_list_is_said_once_on_the_list_in_the_widgets_own_words(): void
    {
        $this->installOneCorrect(['en' => 'Mark one.', 'pt-BR' => 'Marque uma.', 'de' => null]);
        $json = self::document([$this->ask('q', ['stem' => 'x', 'options' => [new stdClass, ['correct' => false]]])]);
        $said = fn (?string $locale = null) => array_map(fn (DocumentProblem $p) => [$p->rule, $p->pointer, $p->message],
            $this->app->make(DocumentCheck::class)->check($json, $locale)->problems);

        $at = ['FORM-055', '/widgets/0/config/options'];
        $this->assertSame([[...$at, 'Mark one.']], $said());
        $this->assertSame([[...$at, 'Marque uma.']], $said('pt_BR'));
        $this->assertSame([[...$at, 'q.one']], $said('de'));
        $this->assertSame([[...$at, 'q.one']], $said('fr'));

        $this->app->setLocale('pt_BR');
        $this->assertSame([[...$at, 'Marque uma.']], $said());
    }

    #[Test]
    public function an_ordinary_rule_gets_a_plain_sentence(): void
    {
        $verdict = $this->widgets([$this->ask('q', ['stem' => '', 'weight' => 'heavy'])]);

        $this->assertSame(['This is required.', 'This is not the kind of value this field takes.'],
            array_map(fn (DocumentProblem $p) => $p->message, $verdict->problems));
    }

    /** @return array<string, array{\Closure(self): list<array<string, mixed>>, string, string}> */
    public static function structures(): array
    {
        $slot = fn (string $id, string $child) => ['slotId' => $id, 'childWidgetId' => $child, 'label' => 'A step'];
        $gate = fn (array $change) => [[...['slotId' => 'b', 'observedSlotId' => 'a', 'aspect' => 'responded', 'equals' => true], ...$change]];
        $gated = fn (array $gates) => fn (self $t) => [$t->stepper('s', ['a' => 'q1', 'b' => 'q2'], ['gates' => $gates]), $t->ask('q1'), $t->ask('q2')];
        $config = fn (array $ids) => ['config' => ['steps' => array_map(fn (string $id) => ['slot' => $id], $ids)]];

        return [
            'two widgets with one id' => [fn (self $t) => [$t->ask('q'), $t->ask('q')], 'ENVELOPE-007', '/widgets/1/widgetId'],
            'a child that is not there' => [fn (self $t) => [$t->stepper('s', ['a' => 'ghost'])], 'ENVELOPE-031', '/widgets/0/slots/0/childWidgetId'],
            'a container holding itself' => [fn (self $t) => [$t->stepper('s', ['a' => 's'])], 'ENVELOPE-031', '/widgets/0/slots/0/childWidgetId'],
            'two slots with one id' => [fn (self $t) => [$t->stepper('s', ['a' => 'q1'], ['slots' => [$slot('a', 'q1'), $slot('a', 'q2')]]), $t->ask('q1'), $t->ask('q2')], 'ENVELOPE-031', '/widgets/0/slots/1/slotId'],
            'one child held twice' => [fn (self $t) => [$t->stepper('s', ['a' => 'q', 'b' => 'q']), $t->ask('q')], 'ENVELOPE-040', '/widgets/0/slots/1/childWidgetId'],
            'containers holding one another' => [fn (self $t) => [$t->stepper('s', ['a' => 't']), $t->stepper('t', ['b' => 's'])], 'ENVELOPE-047', '/widgets/0/slots/0/childWidgetId'],
            'settings that do not place a slot' => [fn (self $t) => [$t->stepper('s', ['a' => 'q'], $config([])), $t->ask('q')], 'envelope:config-slot-missing', '/widgets/0/slots/0'],
            'settings that place an unknown slot' => [fn (self $t) => [$t->stepper('s', ['a' => 'q'], $config(['a', 'zz'])), $t->ask('q')], 'envelope:config-slot-unknown', '/widgets/0/config/steps/1/slot'],
            'settings that place a slot twice' => [fn (self $t) => [$t->stepper('s', ['a' => 'q'], $config(['a', 'a'])), $t->ask('q')], 'envelope:config-slot-repeated', '/widgets/0/config/steps/1/slot'],
            'slots in another order' => [fn (self $t) => [$t->stepper('s', ['a' => 'q1', 'b' => 'q2'], $config(['b', 'a'])), $t->ask('q1'), $t->ask('q2')], 'envelope:slot-order', '/widgets/0/slots'],
            'slots on a widget that places none' => [fn (self $t) => [['slots' => [$slot('a', 'q2')], 'aggregationPolicy' => 'mean', 'unattemptedChildPolicy' => 'count-as-zero'] + $t->ask('q1'), $t->ask('q2')], 'envelope:slots-without-slot-field', '/widgets/0/slots'],
            'a gate on a missing slot' => [$gated($gate(['slotId' => 'zz'])), 'ENVELOPE-035', '/widgets/0/gates'],
            'a gate watching a missing slot' => [$gated($gate(['observedSlotId' => 'zz'])), 'ENVELOPE-035', '/widgets/0/gates'],
            'a gate watching itself' => [$gated($gate(['observedSlotId' => 'b'])), 'ENVELOPE-035', '/widgets/0/gates'],
            'a gate on an unknown aspect' => [$gated($gate(['aspect' => 'score'])), 'CONTAINER-028', '/widgets/0/gates'],
            'a gate that is not yes or no' => [$gated($gate(['equals' => 'yes'])), 'ENVELOPE-035', '/widgets/0/gates'],
            'a gate with another key' => [$gated($gate(['not' => true])), 'ENVELOPE-035', '/widgets/0/gates'],
            'two gates on one slot' => [$gated([...$gate([]), ...$gate(['aspect' => 'complete'])]), 'ENVELOPE-035', '/widgets/0/gates'],
        ];
    }

    #[Test]
    #[DataProvider('structures')]
    public function widgets_that_do_not_fit_together_are_refused(\Closure $widgets, string $rule, string $pointer): void
    {
        $verdict = $this->widgets($widgets($this));

        $this->assertSame([$rule, $pointer], self::found($verdict->problems)[0] ?? null, json_encode($verdict));
        $this->assertFalse($verdict->savable());
        foreach ($verdict->problems as $problem) {
            $this->assertDoesNotMatchRegularExpression('/[A-Z]+-\d{3}/', $problem->message);
            $this->assertMatchesRegularExpression('/[^\s(][.]$/', $problem->message);
        }
    }

    // It cannot run -------------------------------------------------------------------------

    #[Test]
    public function an_installed_form_schema_whose_bytes_changed_is_never_checked_against(): void
    {
        $changed = false;
        foreach (File::allFiles($this->privateRoot) as $file) {
            if (str_contains((string) file_get_contents($file->getPathname()), 'q.stem')) {
                chmod($file->getPathname(), 0o644);
                file_put_contents($file->getPathname(), '{}');
                $changed = true;
            }
        }
        $this->assertTrue($changed);

        $this->expectException(CheckUnavailable::class);
        $this->widgets([$this->ask()]);
    }
}
